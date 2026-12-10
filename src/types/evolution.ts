export interface LocalBridgeMetadata {
  instance_name?: string;
  connection_status?: string;
  owner_jid?: string | null;
  profile_name?: string | null;
  last_heartbeat_at?: string | null;
  groups_synced_at?: string | null;
  groups_count?: number;
}

export interface AvailableEvolutionServer {
  id: string;
  name: string;
  capacity_limit: number;
  active_instances: number;
  is_local_bridge?: boolean;
  bridge_metadata?: LocalBridgeMetadata | null;
}

export interface EvolutionInstance {
  id: string;
  user_id: string;
  catalog_id: string | null;
  name: string;
  instance_key: string;
  status: 'pending' | 'connected' | 'disconnected';
  qrcode: string | null;
  pairing_code?: string | null;
  server_id?: string;
  created_at: string;
}

export interface EvolutionStatusResponse {
  instance: {
    instanceName: string;
    status: string;
  };
  qrcode?: {
    base64: string;
  };
}
