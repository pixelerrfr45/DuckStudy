const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);

// A proxy may forward the public Host or rewrite it and pin PUBLIC_ORIGIN.
// Never use the incoming Origin itself to choose the list of allowed sites.
export function originPolicy(configured, tls) {
  if (configured) {
    const url = new URL(configured);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
      throw Error('PUBLIC_ORIGIN must be an HTTPS origin such as https://study.example.com.');
    }
    return () => [url.origin];
  }
  return host => {
    // These values are also used in the page's Content-Security-Policy header.
    if (!host || !/^(?:[a-z0-9.-]+|\[[a-f0-9:]+\])(?::\d{1,5})?$/i.test(host)) return [];
    const url = URL.parse(`https://${host}`);
    if (!url) return [];
    const origins = [url.origin];
    if (!tls && loopback.has(url.hostname)) origins.push(new URL(`http://${host}`).origin);
    return origins;
  };
}
