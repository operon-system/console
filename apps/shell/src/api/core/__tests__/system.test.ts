import { describe, expect, it } from 'vitest';

import { isCorePlugin, listSystemPlugins, mapRawPlugin } from '../system';

describe('system core api & helpers (Phase 1 Local Analytics)', () => {
  describe('isCorePlugin', () => {
    it('should return true for Phase 1 core local plugins', () => {
      expect(isCorePlugin('operon')).toBe(true);
      expect(isCorePlugin('vault')).toBe(true);
    });

    it('should return false for legacy aliases and unknown plugin IDs', () => {
      expect(isCorePlugin('identity')).toBe(false);
      expect(isCorePlugin('core-iam')).toBe(false);
      expect(isCorePlugin('workers')).toBe(false);
      expect(isCorePlugin('custom-ai')).toBe(false);
      expect(isCorePlugin('')).toBe(false);
    });
  });

  describe('mapRawPlugin', () => {
    it('should map core plugin correctly', () => {
      const raw = {
        id: 'operon',
        name: 'Operon Core',
        version: '1.0.0',
      };
      const plugin = mapRawPlugin(raw);
      expect(plugin.id).toBe('operon');
      expect(plugin.is_core).toBe(true);
      expect(plugin.is_system).toBe(true);
      expect(plugin.name).toBe('Operon Core');
    });

    it('should map extension plugin with defaults', () => {
      const raw = {
        id: 'third-party-tool',
      };
      const plugin = mapRawPlugin(raw);
      expect(plugin.id).toBe('third-party-tool');
      expect(plugin.is_core).toBe(false);
      expect(plugin.name).toBe('third-party-tool');
      expect(plugin.version).toBe('1.0.0');
    });
  });

  describe('listSystemPlugins', () => {
    it('returns canonical local plugins without remote services', async () => {
      const plugins = await listSystemPlugins();
      expect(plugins.map((p) => p.id)).toEqual(['operon', 'vault']);
    });
  });
});
