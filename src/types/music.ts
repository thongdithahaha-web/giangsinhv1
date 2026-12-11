export interface MusicTrackMeta {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  source?: 'file' | 'url';
  externalUrl?: string;
  provider?: 'kappa' | 'tmpfiles' | 'url';
}

export interface SystemMusicState {
  mode: 'synth' | 'custom';
  activeTrackId: string | null;
  volume: number;
  loop: boolean;
  tracks: MusicTrackMeta[];
  version: number;
  updatedAt: string;
}

export interface AdminStatusResponse {
  setupRequired: boolean;
  defaultUsername: string;
  authenticated: boolean;
  username: string | null;
}

export const DEFAULT_CLIENT_MUSIC_STATE: SystemMusicState = {
  mode: 'synth',
  activeTrackId: null,
  volume: 0.75,
  loop: true,
  tracks: [],
  version: 0,
  updatedAt: '',
};
