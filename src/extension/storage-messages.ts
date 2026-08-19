export const STORAGE_REVISION_KEY = 'extension-storage-revision-v1';

export type StorageWriteMode = 'regular' | 'replacement';

export interface StorageReadMessage {
  type: 'extension-storage-read';
  keys: string[];
}

export interface StorageWriteMessage {
  type: 'extension-storage-write';
  mode: StorageWriteMode;
  expectedRevision?: number;
  values: Record<string, unknown>;
}

export type StorageMessage = StorageReadMessage | StorageWriteMessage;

export interface StorageReadResponse {
  ok: true;
  revision: number;
  values: Record<string, unknown>;
}

export interface StorageWriteResponse {
  ok: true;
  revision: number;
}

export interface StorageErrorResponse {
  ok: false;
  error: string;
}

export type StorageResponse =
  | StorageReadResponse
  | StorageWriteResponse
  | StorageErrorResponse;

export const isStorageReadResponse = (
  response: StorageResponse
): response is StorageReadResponse => response.ok && 'values' in response;

export const isStorageWriteResponse = (
  response: StorageResponse
): response is StorageWriteResponse => response.ok && !('values' in response);
