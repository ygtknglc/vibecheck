export const validUsername=(value:unknown):value is string=>typeof value==='string'&&/^[a-z0-9_]{3,24}$/.test(value);
