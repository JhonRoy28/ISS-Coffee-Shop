const isValidPassword = (password) =>
  typeof password === "string"
  && password.length >= 12
  && password.length <= 128
  && /[A-Z]/.test(password)
  && /[a-z]/.test(password)
  && /[^A-Za-z0-9\s]/.test(password);

module.exports = isValidPassword;
