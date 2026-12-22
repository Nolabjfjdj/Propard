import React from 'react';
import SafeLink from './SafeLink';

const URL_PATTERN = /https?:\/\/[^\s<>{}]+/gi;
const isImageUrl = url => /\.(?:avif|bmp|gif|jpe?g|png|svg|webp)(?:[?#].*)?$/i.test(url);

export default function LinkText({ text = '' }) {
  const value = String(text);
  const parts = [];
  let last = 0;
  let match;
  let index = 0;
  while ((match = URL_PATTERN.exec(value))) {
    let url = match[0];
    let trailing = '';
    while (/[.,!?;:)]$/.test(url)) {
      trailing = url.slice(-1) + trailing;
      url = url.slice(0, -1);
    }
    if (match.index > last) parts.push(value.slice(last, match.index));
    const key = 'url-' + index++;
    parts.push(<React.Fragment key={key}><SafeLink href={url}>{url}</SafeLink>{isImageUrl(url) && <img src={url} alt="Aperçu de l’image" loading="lazy" referrerPolicy="no-referrer" style={{ display: 'block', maxWidth: '100%', maxHeight: 320, objectFit: 'contain', borderRadius: 10, marginTop: 8 }} />}</React.Fragment>);
    if (trailing) parts.push(trailing);
    last = match.index + match[0].length;
  }
  if (last < value.length) parts.push(value.slice(last));
  return <>{parts}</>;
}
