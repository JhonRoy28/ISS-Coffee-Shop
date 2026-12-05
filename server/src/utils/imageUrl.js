const isValidImageUrl = (value) => {
  if (value == null || value === "") return true;
  if (typeof value !== "string" || value.length > 2048) return false;

  try {
    const url = new URL(value);
    return url.protocol === "https:"
      && Boolean(url.hostname)
      && !url.username
      && !url.password;
  } catch {
    return false;
  }
};

module.exports = isValidImageUrl;
