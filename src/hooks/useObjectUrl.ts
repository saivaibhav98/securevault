import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Manages object URLs cleanly and guarantees revocation when replaced or unmounted
 * so decrypted/encrypted blobs are released from browser memory promptly.
 */
export function useObjectUrl() {
  const urlRef = useRef<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);

  const revoke = useCallback(() => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    setUrl(null);
  }, []);

  const create = useCallback((blob: Blob): string => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
    }
    const nextUrl = URL.createObjectURL(blob);
    urlRef.current = nextUrl;
    setUrl(nextUrl);
    return nextUrl;
  }, []);

  useEffect(() => {
    return () => {
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
      }
    };
  }, []);

  return { url, create, revoke };
}
