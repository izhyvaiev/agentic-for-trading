import { KibanaAuthService } from '../auth/kibana-auth';
import {
  IndicesResponse,
  MappingsResponse,
  SearchResponse,
  ESQLResponse,
  ShardsResponse,
  ProxyRequest,
  ProxyResponse,
} from '../types/elasticsearch';

export class KibanaClient {
  private authService: KibanaAuthService;
  private kibanaUrl: string;
  private isAuthenticated: boolean = false;

  constructor(kibanaUrl: string, username: string, password: string) {
    this.kibanaUrl = kibanaUrl.replace(/\/$/, '');
    this.authService = new KibanaAuthService(
      this.kibanaUrl,
      username,
      password
    );
  }

  /**
   * Authenticate with Kibana
   */
  async authenticate(): Promise<void> {
    await this.authService.authenticate();
    this.isAuthenticated = true;
  }

  /**
   * Check if authenticated
   */
  isReady(): boolean {
    return this.isAuthenticated && this.authService.isAuthenticatedUser();
  }

  /**
   * Make a proxy request to Elasticsearch through Kibana
   */
  async makeRequest(request: ProxyRequest): Promise<ProxyResponse> {
    if (!this.isReady()) {
      throw new Error('Client not authenticated. Call authenticate() first.');
    }

    const axiosInstance = this.authService.getAxiosInstance();

    try {
      const response = await axiosInstance.post('/api/console/proxy', {
        method: request.method,
        path: request.path,
        body: request.body,
        params: request.params,
      });

      return {
        status: response.status,
        headers: response.headers as Record<string, string>,
        data: response.data,
      };
    } catch (error) {
      throw this.handleRequestError(error);
    }
  }

  /**
   * List all indices
   * Endpoint: GET /_cat/indices?format=json
   */
  async listIndices(): Promise<IndicesResponse[]> {
    const response = await this.makeRequest({
      method: 'GET',
      path: '/_cat/indices',
      params: { format: 'json' },
    });

    return response.data as IndicesResponse[];
  }

  /**
   * Get mappings for a specific index
   * Endpoint: GET /{index}/_mapping
   */
  async getMappings(index: string): Promise<MappingsResponse> {
    if (!index || index.trim() === '') {
      throw new Error('Index name is required');
    }

    const response = await this.makeRequest({
      method: 'GET',
      path: `/${encodeURIComponent(index)}/_mapping`,
    });

    return response.data as MappingsResponse;
  }

  /**
   * Execute a search query
   * Endpoint: POST /_search
   */
  async search(query: any): Promise<SearchResponse> {
    if (!query || typeof query !== 'object') {
      throw new Error('Query must be a valid object');
    }

    const response = await this.makeRequest({
      method: 'POST',
      path: '/_search',
      body: query,
    });

    return response.data as SearchResponse;
  }

  /**
   * Execute an ES|QL query
   * Endpoint: POST /_query?format=json
   */
  async executeESQL(query: string): Promise<ESQLResponse> {
    if (!query || query.trim() === '') {
      throw new Error('ES|QL query is required');
    }

    const response = await this.makeRequest({
      method: 'POST',
      path: '/_query',
      params: { format: 'json' },
      body: { query },
    });

    return response.data as ESQLResponse;
  }

  /**
   * Get shard information
   * Endpoint: GET /_cat/shards?format=json
   */
  async getShards(index?: string): Promise<ShardsResponse> {
    const params: Record<string, string> = { format: 'json' };

    if (index && index.trim() !== '') {
      params.index = index;
    }

    const response = await this.makeRequest({
      method: 'GET',
      path: '/_cat/shards',
      params,
    });

    return response.data as ShardsResponse;
  }

  /**
   * Get authentication status (for debugging/monitoring)
   */
  getAuthStatus() {
    return this.authService.getAuthStatus();
  }

  /**
   * Logout and clear session
   */
  async logout(): Promise<void> {
    await this.authService.logout();
    this.isAuthenticated = false;
  }

  /**
   * Handle request errors
   */
  private handleRequestError(error: unknown): Error {
    if (error instanceof Error) {
      return error;
    }
    return new Error(`Request failed: ${String(error)}`);
  }
}
