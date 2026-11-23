module.exports = {
  env: {
    browser: true,
    es2021: true,
    node: true,
  },
  parserOptions: {
    ecmaFeatures: {
      jsx: true,
    },
    ecmaVersion: 2022,
    sourceType: 'module',
  },
  plugins: [],
  rules: {
    'no-undef': 'error',
    'no-unused-vars': 'off',
  },
  globals: {
    __DEV__: 'readonly',
    FormData: 'readonly',
    Blob: 'readonly',
    File: 'readonly',
    fetch: 'readonly',
    alert: 'readonly',
    atob: 'readonly',
    btoa: 'readonly',
    setTimeout: 'readonly',
    clearTimeout: 'readonly',
    setInterval: 'readonly',
    clearInterval: 'readonly',
    requestAnimationFrame: 'readonly',
    cancelAnimationFrame: 'readonly',
    console: 'readonly',
    Buffer: 'readonly',
  },
};
