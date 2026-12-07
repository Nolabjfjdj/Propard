const express=require('express');
const http=require('http');
const {Server}=require('socket.io');
const mongoose=require('mongoose');
const cors=require('cors');
const jwt=require('jsonwebtoken');
const path=require('path');
const {randomUUID}=require('crypto');
const {createCallStateManager}=require('./services/callState');
const {createSocketRateLimiter}=require('./services/socketRateLimit');
const {
  disconnectUserSessionSockets: disconnectSessionSockets,
  scheduleSocketSessionExpiry
} = require('./services/socketSessions');
const {connectShards}=require('./db/shards');
const {
  isEncryptedMessagePayload,
  isSessionDescription,
  isIceCandidate
}=require('./utils/inputValidation');
require('dotenv').config();

if (Buffer.byteLength(process.env.JWT_SECRET || '', 'utf8') < 32) {
  console.error('JWT_SECRET doit contenir au moins 32 octets.');
  process.exit(1);
}

const app=express();
const server=http.createServer(app);

app.set('trust proxy',1);

const frontendOrigins = new Set(
  (process.env.FRONTEND_ORIGINS || process.env.FRONTEND_ORIGIN || 'https://propard.site')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean)
);

for (const origin of frontendOrigins) {
  let parsedOrigin;

  try {
    parsedOrigin = new URL(origin);
  } catch (error) {
    throw new Error(`FRONTEND_ORIGINS contient une origine invalide: ${JSON.stringify(origin)} (${error.message})`);
  }

  if (
    origin === '*' ||
    parsedOrigin.origin !== origin ||
    !['https:', 'http:'].includes(parsedOrigin.protocol)
  ) {
    throw new Error('FRONTEND_ORIGINS doit contenir uniquement des origines exactes, jamais *.');
  }
}

const isAllowedFrontendOrigin = origin =>
  !origin || frontendOrigins.has(origin);

const io=new Server(server,{
  cors:{
    origin:(origin,callback)=>{
      callback(null,isAllowedFrontendOrigin(origin));
    },
    methods:['GET','POST']
  },
  allowRequest:(req,callback)=>{
    callback(null,isAllowedFrontendOrigin(req.headers.origin));
  }
});

app.use(cors({
  origin:(origin,callback)=>{
    callback(null,isAllowedFrontendOrigin(origin));
  }
}));

app.use((req,res,next)=>{
  const startedAt=Date.now();
  const requestId=req.headers['cf-ray'] || randomUUID();

  res.on('finish',()=>{
    console.log('[HTTP_REQUEST] '+JSON.stringify({
      requestId,
      timestamp:new Date().toISOString(),
      method:req.method,
      path:req.path,
      statusCode:res.statusCode,
      durationMs:Date.now()-startedAt,
      ip:req.ip || null,
      socketIp:req.socket?.remoteAddress || null,
      cfConnectingIp:req.headers['cf-connecting-ip'] || null,
      xRealIp:req.headers['x-real-ip'] || null,
      xForwardedFor:req.headers['x-forwarded-for'] || null,
      cfWorker:req.headers['cf-worker'] || null,
      cdnLoop:req.headers['cdn-loop'] || null,
      cfRay:req.headers['cf-ray'] || null,
      host:req.headers.host || null,
      origin:req.headers.origin || null,
      referer:req.headers.referer || null,
      userAgent:req.headers['user-agent'] || null
    }));
  });

  next();
});

app.use(express.json({limit:'1.5mb'}));

app.use((req,res,next)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('Strict-Transport-Security','max-age=31536000; includeSubDomains');
  res.setHeader('Permissions-Policy','camera=(self), microphone=(self), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; " +
    "script-src 'self' https://challenges.cloudflare.com; " +
    "script-src-elem 'self' https://challenges.cloudflare.com; " +
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src 'self' https://fonts.gstatic.com data:; " +
    "img-src 'self' data: blob:; " +
    "media-src 'self' blob:; " +
    "connect-src 'self' https: wss: turn: turns: stun: https://challenges.cloudflare.com; " +
    "frame-src 'self' https://challenges.cloudflare.com; " +
    "frame-ancestors 'none'; " +
    "base-uri 'self'; " +
    "form-action 'self'"
  );
  next();
});

const databaseReady=connectShards();

const connectedUsers=new Map();
const activeConversations=new Map();
const socketRateLimiter=createSocketRateLimiter();

const fileCleanupInterval=setInterval(()=>{
  retryPendingFileCleanup().catch(error=>{
    console.error('File cleanup worker error:',error);
  });
},15*60*1000);
fileCleanupInterval.unref?.();

const socketRateLimitCleanup=setInterval(()=>{
  socketRateLimiter.cleanup();
},60000);
socketRateLimitCleanup.unref?.();

function allowSocketEvent(socket,event,max,windowMs){
  return socketRateLimiter.allow(
    socket.userId || `socket:${socket.id}`,
    event,
    max,
    windowMs
  );
}

function getActivePrivateCall(userA,userB){
  const call=privateCalls.get(getPrivateCallKey(userA,userB));
  if(!call) return null;

  const a=userA.toString();
  const b=userB.toString();

  if(
    (call.callerId===a && call.receiverId===b) ||
    (call.callerId===b && call.receiverId===a)
  ){
    return call;
  }

  return null;
}

function addConnection(userId,socketId){
  if(!connectedUsers.has(userId)){
    connectedUsers.set(userId,new Set());
  }
  connectedUsers.get(userId).add(socketId);
}

function removeConnection(userId,socketId){
  const set=connectedUsers.get(userId);
  if(!set) return false;
  set.delete(socketId);
  if(set.size===0){
    connectedUsers.delete(userId);
    return true;
  }
  return false;
}

function setActiveConversation(userId,socketId,conversation){
  if(!userId || !socketId) return;

  if(!conversation?.active){
    const userConversations=activeConversations.get(userId.toString());
    if(!userConversations) return;

    userConversations.delete(socketId);
    if(userConversations.size===0){
      activeConversations.delete(userId.toString());
    }
    return;
  }

  const type=conversation.type;
  const conversationId=conversation.id?.toString();

  if(
    (type!=='private' && type!=='group') ||
    !mongoose.isValidObjectId(conversationId)
  ){
    return;
  }

  let userConversations=activeConversations.get(userId.toString());
  if(!userConversations){
    userConversations=new Map();
    activeConversations.set(userId.toString(),userConversations);
  }

  userConversations.set(socketId,{
    type,
    id:conversationId
  });
}

function isConversationActive(userId,type,conversationId){
  const userConversations=activeConversations.get(userId.toString());
  if(!userConversations) return false;

  const normalizedId=conversationId?.toString();

  for(const conversation of userConversations.values()){
    if(
      conversation.type===type &&
      conversation.id===normalizedId
    ){
      return true;
    }
  }

  return false;
}

function removeActiveConversation(userId,socketId){
  const userConversations=activeConversations.get(userId.toString());
  if(!userConversations) return;

  userConversations.delete(socketId);
  if(userConversations.size===0){
    activeConversations.delete(userId.toString());
  }
}

function emitToUser(ioInstance,userId,event,payload){
  const set=connectedUsers.get(userId);
  if(!set || set.size===0) return false;

  for(const socketId of set){
    ioInstance.to(socketId).emit(event,payload);
  }

  return true;
}

function disconnectUserSockets(userId,event='sessionExpired',payload={message:'Session expirée. Reconnecte-toi.'}){
  const set=connectedUsers.get(userId?.toString());
  if(!set || set.size===0) return 0;

  let disconnected=0;

  for(const socketId of [...set]){
    const socket=io.sockets.sockets.get(socketId);
    if(!socket) continue;

    socket.emit(event,payload);
    socket.disconnect(true);
    disconnected++;
  }

  return disconnected;
}

function disconnectUserSessionSockets(userId, sessionJti) {
  return disconnectSessionSockets(io, connectedUsers, userId, sessionJti);
}

app.set('io',io);
app.set('disconnectUserSockets',disconnectUserSockets);
app.set('disconnectUserSessionSockets',disconnectUserSessionSockets);
app.set('connectedUsers',connectedUsers);
app.set('emitToUser',emitToUser);

app.use('/api/auth',require('./routes/auth'));
app.use('/api/auth/passkeys',require('./routes/passkeys'));
app.use('/api/friends',require('./routes/friends'));
app.use('/api/admin',require('./routes/admin'));
app.use('/api/staff',require('./routes/staff'));
app.use('/api/announcements',require('./routes/announcements'));
app.use('/api',require('./routes/turn'));
app.use('/api/reports',require('./routes/reports'));
app.use('/api/groups',require('./routes/groups'));
app.use('/api/files',require('./routes/files'));
app.use('/api/notes',require('./routes/notes'));
app.use('/api/push',require('./routes/push'));
app.use('/api/reminders',require('./routes/reminders'));
app.use('/api/scheduled-messages',require('./routes/scheduledMessages'));
app.use('/api/vault',require('./routes/vault'));
app.use('/api/conversation-folders',require('./routes/conversationFolders'));
app.use('/api/ai',require('./routes/ai'));

app.get('/health',(req,res)=>res.status(200).send('OK'));

const Message=require('./models/Message');
const User=require('./models/User');
const Group=require('./models/Group');
const GroupMessage=require('./models/GroupMessage');
const FileAttachment=require('./models/FileAttachment');
const Reminder=require('./models/Reminder');
const ScheduledMessage=require('./models/ScheduledMessage');
const {sendPushNotification}=require('./services/push');
const {retryPendingFileCleanup}=require('./services/fileCleanup');

let reminderWorkerRunning = false;
async function deliverDueReminders() {
  if (reminderWorkerRunning || !mongoose.connections.some(connection => connection.readyState === 1)) return;
  reminderWorkerRunning = true;
  try {
    for (let index = 0; index < 20; index += 1) {
      const now = new Date();
      const reminder = await Reminder.findOneAndUpdate(
        {
          dueAt: { $lte: now },
          nextAttemptAt: { $lte: now },
          attempts: { $lt: 20 },
          $or: [
            { status: 'pending' },
            { status: 'processing', claimedAt: { $lte: new Date(now.getTime() - 5 * 60 * 1000) } }
          ]
        },
        {
          $set: { status: 'processing', claimedAt: now }
        },
        { returnDocument: 'after', sort: { dueAt: 1 } }
      );
      if (!reminder) break;
      try {
        const delivery = await sendPushNotification(reminder.user, {
          title: 'Rappel Propard',
          body: reminder.title,
          url: '/settings',
          tag: 'reminder-' + reminder._id.toString(),
          data: { type: 'reminder', reminderId: reminder._id.toString(), url: '/settings' }
        });
        if (!delivery || delivery.delivered < 1) {
          throw new Error('Aucune notification push remise à un appareil.');
        }
        await Reminder.updateOne(
          { _id: reminder._id, status: 'processing' },
          { $set: { status: 'sent', sentAt: new Date(), claimedAt: null } }
        );
      } catch (error) {
        await Reminder.updateOne(
          { _id: reminder._id, status: 'processing' },
          {
            $set: {
              status: reminder.attempts >= 19 ? 'failed' : 'pending',
              claimedAt: null,
              nextAttemptAt: new Date(Date.now() + 5 * 60 * 1000)
            },
            $inc: { attempts: 1 }
          }
        );
        console.error('Reminder delivery failed:', error?.message || error);
      }
    }
  } catch (error) {
    console.error('Reminder worker error:', error);
  } finally {
    reminderWorkerRunning = false;
  }
}

const reminderWorkerInterval = setInterval(deliverDueReminders, 15000);
reminderWorkerInterval.unref?.();

let scheduledMessageWorkerRunning = false;
async function deliverScheduledMessages() {
  if (scheduledMessageWorkerRunning || !mongoose.connections.some(connection => connection.readyState === 1)) return;
  scheduledMessageWorkerRunning = true;
  try {
    for (let index = 0; index < 20; index += 1) {
      const now = new Date();
      const scheduled = await ScheduledMessage.findOneAndUpdate(
        {
          dueAt: { $lte: now },
          nextAttemptAt: { $lte: now },
          attempts: { $lt: 10 },
          $or: [
            { status: 'pending' },
            { status: 'processing', claimedAt: { $lte: new Date(now.getTime() - 5 * 60 * 1000) } }
          ]
        },
        { $set: { status: 'processing', claimedAt: now } },
        { returnDocument: 'after', sort: { dueAt: 1 } }
      );
      if (!scheduled) break;
      try {
        if (scheduled.recipient) {
          const [senderAccount, recipientAccount] = await Promise.all([
            User.findById(scheduled.sender).select('username ipAlias blockedUsers pendingDeletionAt'),
            User.findById(scheduled.recipient).select('friends blockedUsers pendingDeletionAt')
          ]);
          const stillFriends = await areFriends(scheduled.sender, scheduled.recipient);
          const recipientStillFriends = (recipientAccount?.friends || []).some(item => item.userId?.toString() === scheduled.sender.toString());
          const blocked = (senderAccount?.blockedUsers || []).some(id => id.toString() === scheduled.recipient.toString()) ||
            (recipientAccount?.blockedUsers || []).some(id => id.toString() === scheduled.sender.toString());
          if (!senderAccount || senderAccount.pendingDeletionAt || !recipientAccount || recipientAccount.pendingDeletionAt || !stillFriends || !recipientStillFriends || blocked) {
            await ScheduledMessage.updateOne({ _id: scheduled._id }, { $set: { status: 'failed', content: '', claimedAt: null, expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) } });
            continue;
          }
          let message = await Message.findOne({ scheduledMessageId: scheduled._id });
          if (!message) {
            message = await Message.create({
              sender: scheduled.sender,
              receiver: scheduled.recipient,
              content: scheduled.content,
              encrypted: true,
              messageType: 'text',
              scheduledMessageId: scheduled._id
            });
          }
          const messageData = {
            _id: message._id.toString(),
            sender: scheduled.sender.toString(),
            senderInfo: { username: senderAccount.username, ipAlias: senderAccount.ipAlias },
            receiver: scheduled.recipient.toString(),
            content: message.content,
            attachments: [],
            encrypted: true,
            messageType: 'text',
            expiresAt: null,
            createdAt: message.createdAt
          };
          emitToUser(io, scheduled.recipient, 'newMessage', messageData);
          emitToUser(io, scheduled.sender, 'messageSent', messageData);
          if (!isConversationActive(scheduled.recipient.toString(), 'private', scheduled.sender.toString())) {
            void sendPushNotification(scheduled.recipient, {
              title: senderAccount.username ? '@' + senderAccount.username : 'Propard',
              body: 'Message programmé reçu',
              url: '/chat/' + scheduled.sender.toString(),
              tag: 'private-' + scheduled.sender.toString(),
              data: { type: 'private-message', senderId: scheduled.sender.toString() }
            });
          }
        } else if (scheduled.group) {
          const [group, senderAccount] = await Promise.all([
            Group.findOne({
              _id: scheduled.group,
              'members.userId': scheduled.sender
            }).select('members keyVersion name'),
            User.findById(scheduled.sender).select('pendingDeletionAt')
          ]);
          if (!group || !senderAccount || senderAccount.pendingDeletionAt || (group.keyVersion || 1) !== scheduled.keyVersion) {
            await ScheduledMessage.updateOne({ _id: scheduled._id }, { $set: { status: 'failed', content: '', claimedAt: null, expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) } });
            continue;
          }
          let message = await GroupMessage.findOne({ scheduledMessageId: scheduled._id });
          if (!message) {
            message = await GroupMessage.create({
              group: scheduled.group,
              sender: scheduled.sender,
              content: scheduled.content,
              encrypted: true,
              keyVersion: scheduled.keyVersion,
              messageType: 'text',
              scheduledMessageId: scheduled._id
            });
          }
          await Group.findByIdAndUpdate(scheduled.group, { lastMessageAt: message.createdAt });
          const populated = await GroupMessage.findById(message._id).populate('sender', 'username displayName avatar ipAlias');
          const payload = { ...populated.toObject(), groupId: scheduled.group.toString() };
          for (const member of group.members || []) {
            const memberId = (member.userId?._id || member.userId).toString();
            emitToUser(io, memberId, 'newGroupMessage', payload);
            if (memberId !== scheduled.sender.toString() && !isConversationActive(memberId, 'group', scheduled.group.toString())) {
              void sendPushNotification(memberId, {
                title: group.name || 'Propard',
                body: 'Nouveau message programmé',
                url: '/group/' + scheduled.group.toString(),
                tag: 'group-' + scheduled.group.toString(),
                data: { type: 'group-message', groupId: scheduled.group.toString() }
              });
            }
          }
        }
        await ScheduledMessage.updateOne(
          { _id: scheduled._id, status: 'processing' },
          { $set: { status: 'sent', deliveredMessageId: scheduled.recipient ? (await Message.findOne({ scheduledMessageId: scheduled._id }).select('_id'))?._id : (await GroupMessage.findOne({ scheduledMessageId: scheduled._id }).select('_id'))?._id, claimedAt: null, content: '', expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) } }
        );
      } catch (error) {
        await ScheduledMessage.updateOne(
          { _id: scheduled._id, status: 'processing' },
          {
            $set: {
              status: scheduled.attempts >= 9 ? 'failed' : 'pending',
              claimedAt: null,
              nextAttemptAt: new Date(Date.now() + 5 * 60 * 1000),
              ...(scheduled.attempts >= 9 ? { content: '', expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) } : {})
            },
            $inc: { attempts: 1 }
          }
        );
        console.error('Scheduled message delivery failed:', error?.message || error);
      }
    }
  } catch (error) {
    console.error('Scheduled message worker error:', error);
  } finally {
    scheduledMessageWorkerRunning = false;
  }
}

const scheduledMessageWorkerInterval = setInterval(deliverScheduledMessages, 10000);
scheduledMessageWorkerInterval.unref?.();



async function areFriends(userId,friendId){
  const user=await User.findById(userId).select('friends');

  return !!user &&
    user.friends.some(
      f=>f.userId.toString()===friendId.toString()
    );
}

async function getFriendNickname(viewerId, friendId){
  const user=await User.findById(viewerId).select('friends');

  if(!user) return null;

  const friendship=user.friends.find(
    f=>f.userId?.toString()===friendId.toString()
  );

  return friendship?.nickname?.trim() || null;
}

/*
 * ─────────────────────────────────────
 * APPELS DE GROUPE
 *
 * État conservé uniquement en mémoire :
 * aucune donnée audio/vidéo n'est stockée par le serveur.
 * Le serveur ne fait que relayer la signalisation WebRTC.
 * ─────────────────────────────────────
 */

const groupCalls=new Map();
const privateCalls=new Map();

const callState=createCallStateManager({
  groupCalls,
  privateCalls,
  emitToUser:(userId,event,payload)=>{
    emitToUser(io,userId,event,payload);
  },
  onCallFinished: async ({type,call,status,durationSeconds}) => {
    try {
      if (type === 'private') {
        const sender = call.callerId;
        const receiver = call.receiverId;
        const content = status === 'missed'
          ? '📵 Appel manqué'
          : `📞 Appel Terminé - Durée : ${Math.floor(durationSeconds / 60).toString().padStart(2,'0')}:${(durationSeconds % 60).toString().padStart(2,'0')}`;
        const message = await Message.create({ sender, receiver, content, encrypted: false, read: false });
        const populated = await Message.findById(message._id)
          .populate('sender', 'username displayName avatar ipAlias');
        emitToUser(io, sender, 'newMessage', populated);
        emitToUser(io, receiver, 'newMessage', populated);
        return;
      }

      if (type === 'group') {
        const content = status === 'missed'
          ? '📵 Appel de groupe manqué'
          : `📞 Appel de groupe Terminé - Durée : ${Math.floor(durationSeconds / 60).toString().padStart(2,'0')}:${(durationSeconds % 60).toString().padStart(2,'0')}`;
        const message = await GroupMessage.create({ group: call.groupId, sender: call.callerId, content, encrypted: false });
        await Group.findByIdAndUpdate(call.groupId, { lastMessageAt: message.createdAt });
        const populated = await GroupMessage.findById(message._id)
          .populate('sender', 'username displayName avatar ipAlias');
        const payload = { ...populated.toObject(), groupId: call.groupId };
        const group = await Group.findById(call.groupId).select('members');
        for (const member of group?.members || []) {
          const memberId = (member.userId?._id || member.userId).toString();
          emitToUser(io, memberId, 'newGroupMessage', payload);
        }
      }
    } catch (error) {
      console.error('Erreur enregistrement historique d’appel:', error);
    }
  }
});

const getPrivateCallKey=callState.getPrivateCallKey;

app.set('callState',callState);

function getGroupCall(groupId){
  return groupCalls.get(groupId.toString());
}

async function getGroupForMember(groupId,userId){
  if(!mongoose.isValidObjectId(groupId) ||
     !mongoose.isValidObjectId(userId)){
    return null;
  }

  return Group.findOne({
    _id:groupId,
    'members.userId':userId
  }).select('_id members name avatar');
}

function emitToGroupCall(call,event,payload){
  for(const memberId of call.members){
    emitToUser(
      io,
      memberId,
      event,
      payload
    );
  }
}

function isCallMember(call,userId){
  return !!call &&
    call.members.has(userId.toString());
}

io.use(async(socket,next)=>{
  try{
    const token=socket.handshake.auth?.token;

    if(typeof token!=='string' || !token.trim()){
      return next(new Error('Unauthorized'));
    }

    const decoded=jwt.verify(token,process.env.JWT_SECRET,{ algorithms:['HS256'] });

    if(!decoded?.id || !Number.isFinite(decoded.exp)){
      return next(new Error('Unauthorized'));
    }

    const tokenSessionVersion=Number.isInteger(decoded.sessionVersion)
      ? decoded.sessionVersion
      : 0;

    const authenticatedUser=await User.findById(decoded.id)
      .select('_id sessionVersion bannedAt +revokedSessions');

    if(
      !authenticatedUser ||
      authenticatedUser.bannedAt ||
      authenticatedUser.sessionVersion!==tokenSessionVersion ||
      (decoded.jti && (authenticatedUser.revokedSessions || []).some(session => session.jti === decoded.jti))
    ){
      return next(new Error('Unauthorized'));
    }

    socket.userId=decoded.id;
    socket.sessionJti=typeof decoded.jti === 'string' ? decoded.jti : null;
    socket.sessionExpiresAt=decoded.exp * 1000;
    next();
  }catch{
    next(new Error('Unauthorized'));
  }
});

io.on('connection',async socket=>{

  scheduleSocketSessionExpiry(socket, socket.sessionExpiresAt);

  const originalSocketOn=socket.on.bind(socket);
  const registerSocketHandler=(event,handler)=>{
    originalSocketOn(event,async(payload,...args)=>{
      const safePayload=payload && typeof payload==='object' && !Array.isArray(payload)
        ? payload
        : {};

      try{
        await handler(safePayload,...args);
      }catch(error){
        console.error(`Socket event "${event}" failed:`,error);
      }
    });
  };

  console.log('[SOCKET_CONNECT] '+JSON.stringify({
    timestamp:new Date().toISOString(),
    socketId:socket.id,
    ip:socket.handshake.address || null,
    cfConnectingIp:socket.handshake.headers['cf-connecting-ip'] || null,
    xRealIp:socket.handshake.headers['x-real-ip'] || null,
    xForwardedFor:socket.handshake.headers['x-forwarded-for'] || null,
    cfWorker:socket.handshake.headers['cf-worker'] || null,
    cdnLoop:socket.handshake.headers['cdn-loop'] || null,
    cfRay:socket.handshake.headers['cf-ray'] || null,
    host:socket.handshake.headers.host || null,
    origin:socket.handshake.headers.origin || null,
    referer:socket.handshake.headers.referer || null,
    userAgent:socket.handshake.headers['user-agent'] || null
  }));

  const wasOffline=!connectedUsers.has(socket.userId);

  addConnection(
    socket.userId,
    socket.id
  );

  if(wasOffline){
    await User.findByIdAndUpdate(
      socket.userId,
      {isOnline:true}
    );
  }

  socket.emit('authenticated',true);

  registerSocketHandler('requestPendingCalls',()=>{
    if(!socket.userId || !allowSocketEvent(socket,'requestPendingCalls',10,60000)) return;

    const pendingPrivateCall = callState.getPendingPrivateCall(socket.userId);

    if(pendingPrivateCall){
      emitToUser(
        io,
        socket.userId,
        'incomingCall',
        {
          callerId: pendingPrivateCall.callerId,
          offer: {
            ...pendingPrivateCall.offer,
            callStartedAt: pendingPrivateCall.startedAt,
            iceCandidates: pendingPrivateCall.pendingIceCandidates || []
          },
          callStartedAt: pendingPrivateCall.startedAt,
          videoCall: Boolean(pendingPrivateCall.videoCall)
        }
      );
    }

    for(const call of callState.getPendingGroupCalls(socket.userId)){
      emitToUser(
        io,
        socket.userId,
        'groupCallInvite',
        {
          groupId: call.groupId,
          callId: call.callId,
          callStartedAt: call.startedAt,
          callerId: call.callerId,
          videoCall: Boolean(call.videoCall)
        }
      );
    }
  });

  // ─────────────────────────────────────
  // MESSAGES
  // ─────────────────────────────────────

  registerSocketHandler('setActiveConversation',({type,id,active=true}={})=>{
    if(!socket.userId || !allowSocketEvent(socket,'setActiveConversation',30,10000)) return;

    setActiveConversation(
      socket.userId,
      socket.id,
      {type,id,active}
    );
  });

  registerSocketHandler('sendMessage',async({receiverId,content,attachmentIds=[],expiresIn=0,messageType='text'}={})=>{
    try{
      if(!socket.userId) return;
      if(!allowSocketEvent(socket,'sendMessage',20,10000)){
        return socket.emit('messageError',{message:'Trop de messages envoyés. Patiente un instant.'});
      }

      if(
        !content ||
        typeof content!=='string' ||
        !content.trim()
      ){
        return;
      }

      if(
        !mongoose.isValidObjectId(receiverId) ||
        !(await areFriends(socket.userId,receiverId))
      ){
        return socket.emit(
          'messageError',
          {message:'Destinataire invalide.'}
        );
      }

      if(!isEncryptedMessagePayload(content)){
        return socket.emit(
          'messageError',
          {message:'Message chiffré invalide ou trop volumineux.'}
        );
      }

      if(
        !Array.isArray(attachmentIds) ||
        attachmentIds.length > 10 ||
        attachmentIds.some(id=>!mongoose.isValidObjectId(id)) ||
        new Set(attachmentIds.map(id=>id.toString())).size !== attachmentIds.length
      ){
        return socket.emit('messageError',{message:'Pièces jointes invalides.'});
      }

      if(!['text','poll'].includes(messageType)){
        return socket.emit('messageError',{message:'Type de message invalide.'});
      }
      if(messageType === 'poll' && attachmentIds.length){
        return socket.emit('messageError',{message:'Les sondages ne peuvent pas contenir de pièces jointes.'});
      }
      if(![0,3600,86400,604800].includes(expiresIn)){
        return socket.emit('messageError',{message:'Durée éphémère invalide.'});
      }
      if(expiresIn > 0 && attachmentIds.length){
        return socket.emit('messageError',{message:'Les messages éphémères ne peuvent pas contenir de pièces jointes.'});
      }
      const expiresAt = expiresIn > 0 ? new Date(Date.now() + expiresIn * 1000) : null;

      if(attachmentIds.length){
        const [readyAttachments, recipientAccount, senderAccount]=await Promise.all([
          FileAttachment.find({
            _id:{$in:attachmentIds},
            sender:socket.userId,
            recipient:receiverId,
            scope:'private',
            status:'ready'
          }).select('_id'),
          User.findById(receiverId).select('friends blockedUsers'),
          User.findById(socket.userId).select('blockedUsers')
        ]);

        const recipientStillAllowsSender=(recipientAccount?.friends || []).some(
          item=>item.userId?.toString()===socket.userId.toString()
        );
        const senderBlockedRecipient=(senderAccount?.blockedUsers || []).some(
          id=>id.toString()===receiverId.toString()
        );
        const recipientBlockedSender=(recipientAccount?.blockedUsers || []).some(
          id=>id.toString()===socket.userId.toString()
        );

        if(
          readyAttachments.length!==attachmentIds.length ||
          !recipientStillAllowsSender ||
          senderBlockedRecipient ||
          recipientBlockedSender
        ){
          return socket.emit('messageError',{message:'Une pièce jointe est indisponible ou non autorisée.'});
        }
      }

      const message=await Message.create({
        sender:socket.userId,
        receiver:receiverId,
        content:content.trim(),
        attachments:attachmentIds,
        originalContent:null,
        encrypted:true,
        messageType,
        expiresAt
      });

      if(attachmentIds.length){
        await FileAttachment.updateMany(
          {_id:{$in:attachmentIds},sender:socket.userId,status:'ready'},
          {$set:{attachedAt:new Date()}}
        );
      }

      const sender=await User
        .findById(socket.userId)
        .select('username ipAlias');

      const messageData={
        _id:message._id.toString(),
        sender:socket.userId,
        senderInfo:sender,
        receiver:receiverId,
        content:message.content,
        attachments:message.attachments.map(id=>id.toString()),
        encrypted:true,
        messageType:message.messageType,
        expiresAt:message.expiresAt,
        createdAt:message.createdAt
      };

      emitToUser(
        io,
        receiverId,
        'newMessage',
        messageData
      );

      if(!isConversationActive(
        receiverId,
        'private',
        socket.userId
      )){
        const receiverNickname =
          await getFriendNickname(
            receiverId,
            socket.userId
          );

        void sendPushNotification(receiverId, {
          title: receiverNickname
            ? receiverNickname
            : sender?.username
              ? `@${sender.username}`
              : 'Propard',
          body: 'Nouveau message',
          url: `/chat/${socket.userId.toString()}`,
          tag: `private-${socket.userId}`,
          data: {
            type: 'private-message',
            senderId: socket.userId.toString()
          }
        });
      }

      socket.emit('messageSent',messageData);

    }catch(e){
      console.error('sendMessage error:',e);

      socket.emit(
        'messageError',
        {message:'Impossible d’envoyer le message.'}
      );
    }
  });

  // ─────────────────────────────────────
  // MESSAGES DE GROUPE
  // ─────────────────────────────────────

  registerSocketHandler('sendGroupMessage',async({groupId,content,keyVersion,attachmentIds=[],expiresIn=0,messageType='text'}={})=>{
    try{
      if(!socket.userId) return;
      if(!allowSocketEvent(socket,'sendGroupMessage',20,10000)){
        return socket.emit('groupMessageError',{message:'Trop de messages envoyés. Patiente un instant.'});
      }

      if(
        !mongoose.isValidObjectId(groupId) ||
        typeof content!=='string' ||
        !content.trim()
      ){
        return socket.emit(
          'groupMessageError',
          {message:'Message de groupe invalide.'}
        );
      }

      if(!isEncryptedMessagePayload(content)){
        return socket.emit(
          'groupMessageError',
          {message:'Message chiffré invalide ou trop volumineux.'}
        );
      }

      if(!Number.isSafeInteger(keyVersion) || keyVersion<1){
        return socket.emit('groupMessageError',{message:'Version de clé invalide. Recharge le groupe.'});
      }

      const group=await Group.findOne({
        _id:groupId,
        'members.userId':socket.userId
      });

      if(!group){
        return socket.emit(
          'groupMessageError',
          {message:'Tu ne fais pas partie de ce groupe.'}
        );
      }

      const currentKeyVersion=Number.isSafeInteger(group.keyVersion) && group.keyVersion>0 ? group.keyVersion : 1;
      if(keyVersion!==currentKeyVersion){
        return socket.emit('groupMessageError',{message:'La clé du groupe a changé. Recharge le groupe avant d’envoyer un message.'});
      }

      if(
        !Array.isArray(attachmentIds) ||
        attachmentIds.length > 10 ||
        attachmentIds.some(id=>!mongoose.isValidObjectId(id)) ||
        new Set(attachmentIds.map(id=>id.toString())).size !== attachmentIds.length
      ){
        return socket.emit('groupMessageError',{message:'Pièces jointes invalides.'});
      }

      if(!['text','poll'].includes(messageType)){
        return socket.emit('groupMessageError',{message:'Type de message invalide.'});
      }
      if(messageType === 'poll' && attachmentIds.length){
        return socket.emit('groupMessageError',{message:'Les sondages ne peuvent pas contenir de pièces jointes.'});
      }
      if(![0,3600,86400,604800].includes(expiresIn)){
        return socket.emit('groupMessageError',{message:'Durée éphémère invalide.'});
      }
      if(expiresIn > 0 && attachmentIds.length){
        return socket.emit('groupMessageError',{message:'Les messages éphémères ne peuvent pas contenir de pièces jointes.'});
      }
      const expiresAt = expiresIn > 0 ? new Date(Date.now() + expiresIn * 1000) : null;

      if(attachmentIds.length){
        const readyAttachments=await FileAttachment.find({
          _id:{$in:attachmentIds},
          sender:socket.userId,
          group:groupId,
          scope:'group',
          groupKeyVersion:currentKeyVersion,
          status:'ready'
        }).select('_id');

        if(readyAttachments.length!==attachmentIds.length){
          return socket.emit('groupMessageError',{message:'Une pièce jointe est indisponible ou non autorisée.'});
        }
      }

      const message=await GroupMessage.create({
        group:groupId,
        sender:socket.userId,
        content:content.trim(),
        attachments:attachmentIds,
        encrypted:true,
        messageType,
        keyVersion:currentKeyVersion,
        expiresAt
      });

      if(attachmentIds.length){
        await FileAttachment.updateMany(
          {_id:{$in:attachmentIds},sender:socket.userId,status:'ready'},
          {$set:{attachedAt:new Date()}}
        );
      }

      group.lastMessageAt=message.createdAt;
      await group.save();

      const sender=await User.findById(socket.userId)
        .select('username displayName avatar ipAlias');

      const messageData={
        _id:message._id.toString(),
        group:groupId.toString(),
        sender:socket.userId,
        senderInfo:sender,
        content:message.content,
        attachments:message.attachments.map(id=>id.toString()),
        encrypted:true,
        messageType:message.messageType,
        keyVersion:message.keyVersion,
        expiresAt:message.expiresAt,
        createdAt:message.createdAt
      };

      for(const member of group.members){
        const memberId=member.userId.toString();

        emitToUser(
          io,
          memberId,
          'newGroupMessage',
          messageData
        );

        if(
          memberId!==socket.userId.toString() &&
          !isConversationActive(
            memberId,
            'group',
            groupId
          )
        ){
          const memberNickname =
            await getFriendNickname(
              memberId,
              socket.userId
            );

          void sendPushNotification(memberId, {
            title: group.name || 'Propard',
            body: memberNickname
              ? `${memberNickname} a envoyé un message`
              : sender?.username
                ? `@${sender.username} a envoyé un message`
                : 'Nouveau message de groupe',
            url: `/group/${groupId.toString()}`,
            tag: `group-${groupId.toString()}`,
            data: {
              type: 'group-message',
              groupId: groupId.toString(),
              senderId: socket.userId.toString()
            }
          });
        }
      }

      socket.emit('groupMessageSent',messageData);

    }catch(e){
      console.error('sendGroupMessage error:',e);

      socket.emit(
        'groupMessageError',
        {message:'Impossible d’envoyer le message de groupe.'}
      );
    }
  });

  // ─────────────────────────────────────
  // WEBRTC PRIVÉ
  // ─────────────────────────────────────

  registerSocketHandler('callUser',async({receiverId,offer,videoCall=false}={})=>{
    if(!socket.userId) return;
    if(!allowSocketEvent(socket,'callUser',3,30000)){
      return socket.emit('callFailed',{message:'Trop de tentatives d’appel. Patiente un instant.'});
    }

    if(!mongoose.isValidObjectId(receiverId) || receiverId.toString()===socket.userId.toString() || !isSessionDescription(offer,'offer')) return;

    if(!(await areFriends(socket.userId,receiverId))){
      return socket.emit(
        'callFailed',
        {message:'Utilisateur non autorisé'}
      );
    }

    const key=getPrivateCallKey(socket.userId,receiverId);
    let call=privateCalls.get(key);

    if(call){
      return socket.emit('callFailed',{message:'Un appel est déjà en cours avec cet utilisateur.'});
    }

    if(!call){
      call={
        callerId:socket.userId.toString(),
        receiverId:receiverId.toString(),
        startedAt:Date.now(),
        offer,
        videoCall:Boolean(videoCall),
        pendingIceCandidates:[]
      };
      privateCalls.set(key,call);
      call.timeout = setTimeout(() => {
        callState.endPrivateCall(call.callerId, call.receiverId);
      }, 45000);
    }

    const delivered=emitToUser(
      io,
      receiverId,
      'incomingCall',
      {
        callerId:socket.userId,
        offer:{...offer,callStartedAt:call.startedAt},
        callStartedAt:call.startedAt,
        videoCall:Boolean(call.videoCall)
      }
    );

    if(!delivered){
      const caller = await User.findById(socket.userId).select('displayName username');
      const receiverNickname =
        await getFriendNickname(
          receiverId,
          socket.userId
        );
      const callerName =
        receiverNickname ||
        caller?.displayName ||
        caller?.username ||
        'Quelqu’un';

      void sendPushNotification(receiverId, {
        title: `${callerName} t’appelle`,
        body: `${callerName} t’appelle sur Propard`,
        url: `/chat/${socket.userId.toString()}`,
        tag: `call-${socket.userId.toString()}`,
        data: {
          type: 'incoming-call',
          callerId: socket.userId.toString()
        }
      });
    }
  });

  registerSocketHandler('answerCall',async({callerId,answer}={})=>{
    if(!socket.userId) return;
    if(!allowSocketEvent(socket,'answerCall',5,10000)) return;

    if(!mongoose.isValidObjectId(callerId) || !isSessionDescription(answer,'answer')) return;

    if(!(await areFriends(socket.userId,callerId))) return;

    const key=getPrivateCallKey(socket.userId,callerId);
    const call=privateCalls.get(key);

    if(
      !call ||
      call.callerId!==callerId.toString() ||
      call.receiverId!==socket.userId.toString() ||
      call.answered
    ){
      return;
    }

    if(!callState.markPrivateCallAnswered(callerId,socket.userId)) return;

    for(const candidate of call.pendingIceCandidates || []){
      emitToUser(
        io,
        socket.userId,
        'iceCandidate',
        {candidate}
      );
    }

    call.pendingIceCandidates=[];

    emitToUser(
      io,
      callerId,
      'callAnswered',
      {
        answer,
        callStartedAt:call.startedAt
      }
    );
  });

  registerSocketHandler('iceCandidate',async({receiverId,candidate}={})=>{
    if(!socket.userId || !allowSocketEvent(socket,'iceCandidate',120,10000)) return;

    if(!mongoose.isValidObjectId(receiverId) || !isIceCandidate(candidate)) return;

    if(!(await areFriends(socket.userId,receiverId))) return;

    const key=getPrivateCallKey(socket.userId,receiverId);
    const call=getActivePrivateCall(socket.userId,receiverId);
    if(!call) return;

    const delivered=emitToUser(
      io,
      receiverId,
      'iceCandidate',
      {candidate}
    );

    if(!delivered && call){
      call.pendingIceCandidates=call.pendingIceCandidates || [];
      if(call.pendingIceCandidates.length < 100){
        call.pendingIceCandidates.push(candidate);
      }
    }
  });

  registerSocketHandler('iceRestartOffer',async({receiverId,offer}={})=>{
    if(!socket.userId || !allowSocketEvent(socket,'iceRestartOffer',10,10000)) return;

    if(!mongoose.isValidObjectId(receiverId) || !isSessionDescription(offer,'offer')) return;

    if(!(await areFriends(socket.userId,receiverId))) return;
    const call=getActivePrivateCall(socket.userId,receiverId);
    if(!call || !call.answered) return;

    emitToUser(
      io,
      receiverId,
      'iceRestartOffer',
      {
        callerId:socket.userId,
        offer
      }
    );
  });

  registerSocketHandler('iceRestartAnswer',async({callerId,answer}={})=>{
    if(!socket.userId || !allowSocketEvent(socket,'iceRestartAnswer',10,10000)) return;

    if(!mongoose.isValidObjectId(callerId) || !isSessionDescription(answer,'answer')) return;

    if(!(await areFriends(socket.userId,callerId))) return;
    const call=getActivePrivateCall(socket.userId,callerId);
    if(!call || !call.answered) return;

    emitToUser(
      io,
      callerId,
      'iceRestartAnswer',
      {answer}
    );
  });

  registerSocketHandler('endCall',async({receiverId}={})=>{
    if(!socket.userId || !allowSocketEvent(socket,'endCall',5,10000)) return;

    if(!mongoose.isValidObjectId(receiverId)) return;

    if(!(await areFriends(socket.userId,receiverId))) return;

    callState.endPrivateCall(
      socket.userId,
      receiverId
    );
  });

  // ─────────────────────────────────────
  // APPELS DE GROUPE — SIGNALISATION
  // ─────────────────────────────────────

  registerSocketHandler('groupCallStart',async({groupId,videoCall=false}={})=>{
    try{
      if(!socket.userId || !allowSocketEvent(socket,'groupCallStart',3,30000)) return;

      const group=await getGroupForMember(
        groupId,
        socket.userId
      );

      if(!group){
        return socket.emit(
          'groupCallError',
          {groupId,message:'Tu ne fais pas partie de ce groupe.'}
        );
      }

      const key=group._id.toString();
      const existing=groupCalls.get(key);

      if(existing){
        const userId=socket.userId.toString();

        // Si un appel est déjà en cours, le bouton d'appel sert aussi
        // de bouton "Rejoindre" : on ajoute directement l'utilisateur
        // à l'appel existant au lieu de créer un nouvel appel.
        existing.members.add(userId);

        socket.emit(
          'groupCallStarted',
          {
            groupId:key,
            callId:existing.callId,
            callStartedAt:existing.startedAt,
            joinedExisting:true,
            videoCall:Boolean(existing.videoCall)
          }
        );

        emitToGroupCall(
          existing,
          'groupCallParticipants',
          {
            groupId:key,
            callId:existing.callId,
            callStartedAt:existing.startedAt,
            participants:[...existing.members]
          }
        );

        return;
      }

      const callerId=socket.userId.toString();
      const pendingInvites=new Set();

      for(const member of group.members){
        const memberId=member.userId.toString();

        if(
          memberId!==callerId &&
          !connectedUsers.has(memberId)
        ){
          pendingInvites.add(memberId);
        }
      }

      const call={
        callId:randomUUID(),
        groupId:key,
        callerId,
        startedAt:Date.now(),
        members:new Set([callerId]),
        pendingInvites,
        videoCall:Boolean(videoCall)
      };

      groupCalls.set(key,call);

      socket.emit(
        'groupCallStarted',
        {
          groupId:key,
          callId:call.callId
        }
      );

      for(const member of group.members){
        const memberId=member.userId.toString();

        if(memberId===socket.userId.toString()) continue;

        const delivered=emitToUser(
          io,
          memberId,
          'groupCallInvite',
          {
            groupId:key,
            callId:call.callId,
            callStartedAt:call.startedAt,
            callerId:socket.userId.toString(),
            videoCall:Boolean(call.videoCall)
          }
        );

        if(!delivered){
          const caller = await User.findById(socket.userId).select('displayName username');
          const callerName = caller?.displayName || caller?.username || 'Quelqu’un';

          void sendPushNotification(memberId, {
            title: `${callerName} t’appelle`,
            body: `${callerName} t’appelle dans ${group.name || 'un groupe'}`,
            url: `/group/${key}`,
            tag: `group-call-${key}`,
            data: {
              type: 'group-call',
              groupId: key,
              callerId: socket.userId.toString()
            }
          });
        }
      }

    }catch(e){
      console.error('groupCallStart error:',e);

      socket.emit(
        'groupCallError',
        {
          groupId,
          message:'Impossible de démarrer l’appel de groupe.'
        }
      );
    }
  });

  registerSocketHandler('groupCallJoin',async({groupId,callId}={})=>{
    try{
      if(!socket.userId || !allowSocketEvent(socket,'groupCallJoin',10,10000)) return;

      const group=await getGroupForMember(
        groupId,
        socket.userId
      );

      if(!group){
        return socket.emit(
          'groupCallError',
          {groupId,message:'Tu ne fais pas partie de ce groupe.'}
        );
      }

      const key=group._id.toString();
      const call=groupCalls.get(key);

      if(!call || call.callId!==callId){
        return socket.emit(
          'groupCallError',
          {groupId:key,callId,message:'Cet appel n’existe plus.'}
        );
      }

      callState.acceptGroupCall(
        key,
        socket.userId
      );

      emitToGroupCall(
        call,
        'groupCallParticipants',
        {
          groupId:key,
          callId:call.callId,
          callStartedAt:call.startedAt,
          participants:[...call.members]
        }
      );

    }catch(e){
      console.error('groupCallJoin error:',e);
      socket.emit(
        'groupCallError',
        {groupId,callId,message:'Impossible de rejoindre l’appel.'}
      );
    }
  });

  const relayGroupCallEvent=async(
    eventName,
    {
      groupId,
      callId,
      receiverId,
      callerId,
      offer,
      answer,
      candidate
    }
  )=>{
    if(!socket.userId || !allowSocketEvent(socket,eventName,180,10000)) return;

    const key=groupId?.toString();
    const call=groupCalls.get(key);

    if(
      !call ||
      call.callId!==callId ||
      !isCallMember(call,socket.userId)
    ){
      return;
    }

    if(
      (eventName==='groupCallOffer' || eventName==='groupCallIceRestartOffer') &&
      !isSessionDescription(offer,'offer')
    ){
      return;
    }

    if(
      (eventName==='groupCallAnswer' || eventName==='groupCallIceRestartAnswer') &&
      !isSessionDescription(answer,'answer')
    ){
      return;
    }

    if(
      eventName==='groupCallIceCandidate' &&
      !isIceCandidate(candidate)
    ){
      return;
    }

    const targetId=(
      receiverId ||
      callerId
    )?.toString();

    if(
      !targetId ||
      targetId===socket.userId.toString() ||
      !isCallMember(call,targetId)
    ){
      return;
    }

    const payload={
      groupId:key,
      callId:call.callId,
      senderId:socket.userId.toString()
    };

    if(offer) payload.offer=offer;
    if(answer) payload.answer=answer;
    if(candidate) payload.candidate=candidate;

    emitToUser(
      io,
      targetId,
      eventName,
      payload
    );
  };

  registerSocketHandler(
    'groupCallOffer',
    payload=>relayGroupCallEvent(
      'groupCallOffer',
      payload || {}
    )
  );

  registerSocketHandler(
    'groupCallAnswer',
    payload=>relayGroupCallEvent(
      'groupCallAnswer',
      payload || {}
    )
  );

  registerSocketHandler(
    'groupCallIceCandidate',
    payload=>relayGroupCallEvent(
      'groupCallIceCandidate',
      payload || {}
    )
  );

  registerSocketHandler(
    'groupCallIceRestartOffer',
    payload=>relayGroupCallEvent(
      'groupCallIceRestartOffer',
      payload || {}
    )
  );

  registerSocketHandler(
    'groupCallIceRestartAnswer',
    payload=>relayGroupCallEvent(
      'groupCallIceRestartAnswer',
      payload || {}
    )
  );

  registerSocketHandler('groupCallLeave',async({groupId,callId}={})=>{
    try{
      if(!socket.userId) return;

      const key=groupId?.toString();
      const call=groupCalls.get(key);

      if(
        !call ||
        call.callId!==callId ||
        !isCallMember(call,socket.userId)
      ){
        return;
      }

      callState.removeUserFromGroupCall(
        key,
        socket.userId
      );

    }catch(e){
      console.error('groupCallLeave error:',e);
    }
  });

  // ─────────────────────────────────────
  // DÉCONNEXION
  // ─────────────────────────────────────

  registerSocketHandler('disconnect',async()=>{
    if(socket.userId){
      removeActiveConversation(
        socket.userId,
        socket.id
      );
      const becameOffline=removeConnection(
        socket.userId,
        socket.id
      );



      if(becameOffline){
        callState.removeUserFromAllCalls(
          socket.userId
        );

        await User.findByIdAndUpdate(
          socket.userId,
          {isOnline:false}
        );
      }
    }
  });
});

// ─────────────────────────────────────────
// PAGES JURIDIQUES PRÉ-RENDUES
// ─────────────────────────────────────────

app.get(
  ['/terms','/terms/'],
  (req,res)=>{
    res.sendFile(
      path.join(
        __dirname,
        'dist',
        'terms.html'
      )
    );
  }
);

app.get(
  ['/privacy','/privacy/'],
  (req,res)=>{
    res.sendFile(
      path.join(
        __dirname,
        'dist',
        'privacy.html'
      )
    );
  }
);

// ─────────────────────────────────────────
// FICHIERS STATIQUES
// ─────────────────────────────────────────

app.use(
  express.static(
    path.join(
      __dirname,
      'dist'
    )
  )
);

app.get(
  '/sitemap.xml',
  (req,res)=>{
    res.type('application/xml');

    res.sendFile(
      path.join(
        __dirname,
        'dist',
        'sitemap.xml'
      )
    );
  }
);

app.get(
  /^(?!\/api).*/,
  (req,res)=>
    res.sendFile(
      path.join(
        __dirname,
        'dist',
        'index.html'
      )
  )
);

const PORT=process.env.PORT || 3000;

databaseReady
  .then(()=>{
    server.listen(
      PORT,
      '0.0.0.0',
      ()=>console.log(
        `🚀 Serveur lancé sur le port ${PORT}`
      )
    );
  })
  .catch(error=>{
    console.error('❌ Impossible de démarrer MongoDB:',error);
    process.exit(1);
  });


process.on('unhandledRejection', reason => {
  console.error('Unhandled promise rejection:', reason);
});

process.on('uncaughtException', error => {
  console.error('Uncaught exception:', error);
  process.exitCode = 1;
  server.close(() => process.exit(1));
  setTimeout(() => process.exit(1), 1000).unref?.();
});
