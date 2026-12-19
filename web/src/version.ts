export const CONTENT_VERSION = "v0.4.2";
export const PROTOCOL_VERSION = "v0.4";
export const CONSENT_VERSION = "v0.4";

/** Demo progress key from the data model: two-true-headlines.demo.<content_version> */
export function demoStorageKey(version: string = CONTENT_VERSION): string {
  return `two-true-headlines.demo.${version}`;
}
