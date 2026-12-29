// Build-time stand-in for react-native's types (the package is a peer dependency, not installed here).
declare module 'react-native' {
  import type { ComponentType } from 'react';
  export const View: ComponentType<any>;
  export const Text: ComponentType<any>;
  export const TextInput: ComponentType<any>;
  export const Pressable: ComponentType<any>;
  export const Modal: ComponentType<any>;
  export const ActivityIndicator: ComponentType<any>;
  export const Image: ComponentType<any>;
  export const Linking: { openURL(url: string): Promise<unknown> };
}
