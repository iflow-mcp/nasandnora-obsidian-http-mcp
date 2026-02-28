import axios, { type AxiosInstance } from 'axios';

const TEST_MODE = process.env.OBSIDIAN_TEST_MODE === 'true';

export class ObsidianClient {
  private client: AxiosInstance;

  constructor(baseUrl: string, apiKey: string) {
    if (TEST_MODE) {
      console.log('Running in TEST MODE - using mock Obsidian client');
      this.client = axios.create({
        baseURL: 'http://localhost:27123',
        headers: {
          Authorization: `Bearer test-key`,
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      });
    } else {
      this.client = axios.create({
        baseURL: baseUrl,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      });
    }
  }

  private validatePath(path: string): void {
    const decoded = decodeURIComponent(path);
    if (decoded.includes('..') || decoded.startsWith('/') || decoded.includes('//')) {
      throw new Error('Invalid path: traversal not allowed');
    }
  }

  private encodePath(path: string): string {
    return path.split('/').map(segment =>
      segment ? encodeURIComponent(segment) : ''
    ).join('/');
  }

  async listVault(path: string = ''): Promise<{ files: string[]; folders: string[] }> {
    this.validatePath(path);

    if (TEST_MODE) {
      return { files: ['test.md'], folders: ['test-folder'] };
    }

    const dirPath = path && !path.endsWith('/') ? `${path}/` : path;
    const encoded = this.encodePath(dirPath);
    const response = await this.client.get(`/vault/${encoded}`);

    const items: string[] = response.data.files || [];

    const files = items.filter(item => !item.endsWith('/'));
    const folders = items
      .filter(item => item.endsWith('/'))
      .map(folder => folder.slice(0, -1));

    return { files, folders };
  }

  async readFile(path: string): Promise<string> {
    this.validatePath(path);

    if (TEST_MODE) {
      return '# Test File\n\nThis is a test file content.';
    }

    const encoded = this.encodePath(path);
    const response = await this.client.get(`/vault/${encoded}`);
    return response.data;
  }

  async writeFile(path: string, content: string): Promise<void> {
    this.validatePath(path);

    if (TEST_MODE) {
      console.log(`TEST MODE: writeFile called for ${path}`);
      return;
    }

    const encoded = this.encodePath(path);
    await this.client.put(`/vault/${encoded}`, content, {
      headers: { 'Content-Type': 'text/markdown' },
    });
  }

  async appendFile(path: string, content: string): Promise<void> {
    this.validatePath(path);

    if (TEST_MODE) {
      console.log(`TEST MODE: appendFile called for ${path}`);
      return;
    }

    const encoded = this.encodePath(path);
    await this.client.patch(`/vault/${encoded}`, content, {
      headers: { 'Content-Type': 'text/markdown' },
    });
  }

  async deleteFile(path: string): Promise<void> {
    this.validatePath(path);

    if (TEST_MODE) {
      console.log(`TEST MODE: deleteFile called for ${path}`);
      return;
    }

    const encoded = this.encodePath(path);
    await this.client.delete(`/vault/${encoded}`);
  }

  async fileExists(path: string): Promise<boolean> {
    this.validatePath(path);

    if (TEST_MODE) {
      return true;
    }

    const encoded = this.encodePath(path);
    try {
      await this.client.get(`/vault/${encoded}`);
      return true;
    } catch {
      return false;
    }
  }

  async getFileInfo(path: string): Promise<{ size: number; modified: string }> {
    this.validatePath(path);

    if (TEST_MODE) {
      return { size: 1024, modified: '2024-01-01T00:00:00Z' };
    }

    const encoded = this.encodePath(path);

    const response = await this.client.get(`/vault/${encoded}`, {
      validateStatus: (status) => status === 200 || status === 404,
    });

    if (response.status === 404) {
      throw new Error('File not found');
    }

    const size = parseInt(response.headers['content-length'] || '0', 10);
    const modified = response.headers['last-modified'] || '';

    return { size, modified };
  }

  async createDirectory(path: string): Promise<{ created: boolean }> {
    this.validatePath(path);

    if (TEST_MODE) {
      console.log(`TEST MODE: createDirectory called for ${path}`);
      return { created: true };
    }

    const dirPath = path.endsWith('/') ? path : `${path}/`;
    const encoded = this.encodePath(dirPath);

    const exists = await this.directoryExists(dirPath);

    if (!exists) {
      await this.client.put(`/vault/${encoded}`, '', {
        headers: { 'Content-Type': 'text/plain' },
      });
      return { created: true };
    }

    return { created: false };
  }

  async directoryExists(path: string): Promise<boolean> {
    try {
      const dirPath = path.endsWith('/') ? path : `${path}/`;
      const encoded = this.encodePath(dirPath);
      await this.client.get(`/vault/${encoded}`, {
        validateStatus: (status) => status === 200 || status === 404,
      });
      return true;
    } catch (error) {
      if (error instanceof Error && error.message.includes('404')) {
        return false;
      }
      throw error;
    }
  }
}