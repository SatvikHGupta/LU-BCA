import { useState } from 'react';

// share the page link instead of forwarding the file itself
export default function ShareButton({ title }) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) return await navigator.share({ title, url });
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // user closed the share sheet or clipboard is blocked
    }
  };

  return (
    <button type="button" className="download-btn" onClick={share}>
      {copied ? 'Link copied' : 'Share'}
    </button>
  );
}
