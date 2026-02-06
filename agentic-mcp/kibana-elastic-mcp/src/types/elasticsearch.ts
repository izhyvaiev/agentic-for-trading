export interface IndicesResponse {
  health: string;
  status: string;
  index: string;
  uuid: string;
  pri: string;
  rep: string;
  'docs.count': string;
  'docs.deleted': string;
  'store.size': string;
  'pri.store.size': string;
}

export interface MappingsResponse {
  [indexName: string]: {
    mappings: {
      properties?: Record<string, any>;
      dynamic_templates?: any[];
      _meta?: any;
    };
  };
}

export interface SearchHit<T = any> {
  _index: string;
  _id: string;
  _score?: number;
  _source?: T;
  _type?: string;
  fields?: Record<string, any>;
  highlight?: Record<string, string[]>;
  inner_hits?: Record<string, any>;
  matched_queries?: string[];
  sort?: any[];
}

export interface SearchResponse<T = any> {
  took: number;
  timed_out: boolean;
  _shards: {
    total: number;
    successful: number;
    skipped: number;
    failed: number;
  };
  hits: {
    total: {
      value: number;
      relation: 'eq' | 'gte';
    };
    max_score: number | null;
    hits: SearchHit<T>[];
  };
  aggregations?: Record<string, any>;
}

export interface ESQLResponse {
  columns: Array<{
    name: string;
    type: string;
  }>;
  values: any[][];
  cursor?: string;
}

export interface ShardInfo {
  index: string;
  shard: number;
  prirep: string;
  state: string;
  docs: string;
  store: string;
  ip: string;
  node: string;
}

export type ShardsResponse = ShardInfo[];

export interface ProxyRequest {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'HEAD';
  path: string;
  body?: any;
  params?: Record<string, string>;
}

export interface ProxyResponse {
  status: number;
  headers: Record<string, string>;
  data: any;
}
