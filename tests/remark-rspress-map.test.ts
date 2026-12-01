import { afterEach, describe, expect, it, rstest } from '@rstest/core';
import { unified } from 'unified';
import { pluginMap } from '../src';

const matchMessage = '[remarkRspressMap] Matched mdx tag, transforming name to RspressMap...';

function mapElement(type: 'mdxJsxFlowElement' | 'mdxJsxTextElement' = 'mdxJsxFlowElement') {
  return {
    type,
    name: 'rspress-map',
    attributes: [{ type: 'mdxJsxAttribute', name: 'marker-text', value: 'Beijing' }],
    children: [],
  };
}

function runRemark<T extends { type: string }>(
  plugin: ReturnType<typeof pluginMap>,
  path: string,
  children: T[],
) {
  const tree = { type: 'root', children };
  return unified().use(plugin.markdown?.remarkPlugins ?? []).run(tree, { path });
}

afterEach(() => {
  rstest.restoreAllMocks();
});

describe('Rspress map remark plugin', () => {
  it('converts every MDX map and logs once across pages', async () => {
    const log = rstest.spyOn(console, 'log').mockImplementation(() => {});
    const plugin = pluginMap();
    const flowMap = mapElement();
    const inlineMap = mapElement('mdxJsxTextElement');
    const secondPageMap = mapElement();

    await Promise.all([
      runRemark(plugin, 'index.mdx', [flowMap, { type: 'paragraph', children: [inlineMap] }]),
      runRemark(plugin, 'guide.mdx', [secondPageMap]),
    ]);

    for (const map of [flowMap, inlineMap, secondPageMap]) {
      expect(map.name).toBe('RspressMap');
      expect(map.attributes).toEqual([{ type: 'mdxJsxAttribute', name: 'markerText', value: 'Beijing' }]);
    }
    expect(log.mock.calls).toEqual([[matchMessage]]);
  });

  it('keeps logging state separate for each plugin instance', async () => {
    const log = rstest.spyOn(console, 'log').mockImplementation(() => {});

    for (const plugin of [pluginMap(), pluginMap()]) {
      await runRemark(plugin, 'index.mdx', [mapElement(), mapElement()]);
    }

    expect(log.mock.calls).toEqual([[matchMessage], [matchMessage]]);
  });

  it('logs again when the same plugin starts another compilation', async () => {
    const log = rstest.spyOn(console, 'log').mockImplementation(() => {});
    const plugin = pluginMap();

    for (let build = 0; build < 2; build++) {
      await plugin.beforeBuild?.({}, true);
      await runRemark(plugin, 'index.mdx', [mapElement(), mapElement()]);
    }

    expect(log.mock.calls).toEqual([[matchMessage], [matchMessage]]);
  });

  it('leaves pages without maps intact and quiet', async () => {
    const log = rstest.spyOn(console, 'log').mockImplementation(() => {});
    const plugin = pluginMap();
    const nodes = [
      { ...mapElement(), name: 'custom-element' },
      { type: 'html', value: '<div>Text</div>' },
    ];
    const original = structuredClone(nodes);

    const tree = await runRemark(plugin, 'plain.mdx', nodes);

    expect(tree).toEqual({ type: 'root', children: original });
    expect(log).not.toHaveBeenCalled();

    await runRemark(plugin, 'guide.mdx', [mapElement()]);

    expect(log.mock.calls).toEqual([[matchMessage]]);
  });

  it('converts literal HTML maps with kebab-case attributes', async () => {
    const log = rstest.spyOn(console, 'log').mockImplementation(() => {});
    const htmlMap = { type: 'html', value: '<rspress-map marker-text="Beijing" />' };

    const tree = await runRemark(pluginMap(), 'map.md', [htmlMap]);

    expect(tree).toEqual({
      type: 'root',
      children: [{
        ...mapElement(),
        name: 'RspressMap',
        attributes: [{ type: 'mdxJsxAttribute', name: 'markerText', value: 'Beijing' }],
      }],
    });
    expect(log).not.toHaveBeenCalledWith(matchMessage);
  });
});
