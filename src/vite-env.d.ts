/// <reference types="vite/client" />

declare module 'virtual:after-fream-source-manifest' {
  export interface BundledSourceFile {
    path: string;
    encoding: 'utf8' | 'base64';
    content: string;
  }
  export const PROJECT_SOURCE_FILES: BundledSourceFile[];
}
