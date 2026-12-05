import { useState } from 'react';
import { Package, Store } from 'lucide-react';

export default function EntityImage({ imageUrl, kind = 'item' }) {
  const [failedUrl, setFailedUrl] = useState('');
  const hasImage = Boolean(imageUrl) && failedUrl !== imageUrl;
  const FallbackIcon = kind === 'supplier' ? Store : Package;

  return (
    <span className={`entity-image entity-image--${kind}`} aria-hidden="true">
      <span className="entity-image__fallback">
        <FallbackIcon size={18} strokeWidth={1.7} />
      </span>
      {hasImage && (
        <img
          src={imageUrl}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailedUrl(imageUrl)}
        />
      )}
    </span>
  );
}
