import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import toast from 'react-hot-toast';
import './ai-response.css';

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast.success('Copied'); }
  catch { toast.error('Copy unavailable. Select the text to copy it.'); }
}
const plainText = node => typeof node === 'string' ? node : Array.isArray(node) ? node.map(plainText).join('') : node?.props ? plainText(node.props.children) : '';
const components = {
  a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
  img: () => null,
  pre: ({ children }) => <div className="ai-code-block"><button type="button" onClick={() => copyText(plainText(children))}>Copy code</button><pre>{children}</pre></div>,
  table: ({ children }) => <div className="ai-table-scroll" tabIndex={0} role="region" aria-label="Response table"><table>{children}</table></div>,
};
export default function AIResponse({ children, copy = false }) {
  const text = typeof children === 'string' ? children : '';
  return <div className="ai-response">
    <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={components}
      urlTransform={url => /^(https?:\/\/|mailto:)/i.test(url) ? url : ''}>{text}</ReactMarkdown>
    {copy && text && <button className="ai-copy-response" type="button" onClick={() => copyText(text)}>Copy response</button>}
  </div>;
}
