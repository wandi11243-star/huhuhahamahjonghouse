// File demo berjalan tanpa server, jadi cookie disimpan di memori per "perangkat".
export const jar = { current: {} }
export const getCookie = (c, name) => jar.current[name]
export const setCookie = (c, name, value) => { jar.current[name] = value }
export const deleteCookie = (c, name) => { delete jar.current[name] }
