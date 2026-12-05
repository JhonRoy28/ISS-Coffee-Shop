export function isValidImageUrl(value) {
  const imageUrl = value.trim();
  if (!imageUrl) return true;
  if (imageUrl.length > 2048) return false;

  try {
    const url = new URL(imageUrl);
    return url.protocol === 'https:'
      && Boolean(url.hostname)
      && !url.username
      && !url.password;
  } catch {
    return false;
  }
}
