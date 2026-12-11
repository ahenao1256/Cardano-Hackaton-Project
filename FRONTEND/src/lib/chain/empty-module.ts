// Módulo vacío para el navegador. tx3-sdk importa `fs/promises` de forma dinámica solo en
// `Protocol.fromFile` (que la dApp no usa); next.config.ts lo apunta aquí en el bundle del
// navegador para que Turbopack no falle al resolverlo.
export {};
