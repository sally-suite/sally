import { IChatPlugin } from "chat-list/types/plugin";
import { IAgent } from "chat-list/types/agent";

/**
 * Apply an admin-configured *built-in agent override* (from the enterprise
 * backend `POST /agent/builtin_configs`) onto a built-in plugin instance.
 *
 * Only the data fields listed below are overridden — all behavior methods
 * (onReceive / onQuickReply / onSend / onLoad / fileConfig / render) are left
 * untouched. Any field that is empty in the override keeps the built-in
 * default, so a partially configured override never breaks the agent.
 */
export function applyBuiltinOverride(
  plugin: IChatPlugin,
  override: Partial<IAgent>
): IChatPlugin {
  if (!override) return plugin;

  if (typeof override.name === 'string' && override.name.trim()) {
    plugin.name = override.name.trim();
  }
  if (typeof override.avatar === 'string' && override.avatar.trim()) {
    // Built-in plugins use an image import; overrides supply an emoji or URL.
    plugin.icon = override.avatar.trim();
  }
  if (typeof override.description === 'string' && override.description.trim()) {
    plugin.description = override.description.trim();
  }
  if (typeof override.introduce === 'string' && override.introduce.trim()) {
    plugin.introduce = override.introduce.trim();
  }
  if (typeof override.instruction === 'string' && override.instruction.trim()) {
    plugin.instruction = override.instruction.trim();
  }
  if (Array.isArray(override.tools) && override.tools.length > 0) {
    plugin.tools = override.tools.slice();
  }

  // Keep a reference to the override row so we can tell it was customized.
  plugin.overrideId = override.id ?? plugin.overrideId;
  plugin.isBuiltinOverride = true;

  return plugin;
}

/**
 * Merge an array of built-in overrides onto a list of built-in plugins,
 * matching by plugin `action`. Returns the (possibly mutated) plugin array.
 */
export function applyBuiltinOverrides(
  plugins: IChatPlugin[],
  overrides: Partial<IAgent>[]
): IChatPlugin[] {
  if (!Array.isArray(overrides) || overrides.length === 0) return plugins;

  const overrideByAction = new Map<string, Partial<IAgent>>();
  for (const ov of overrides) {
    if (ov && typeof ov.action === 'string' && ov.action) {
      overrideByAction.set(ov.action.toLowerCase(), ov);
    }
  }
  if (overrideByAction.size === 0) return plugins;

  return plugins.map((plugin) => {
    const action = (plugin.action || '').toLowerCase();
    const override = overrideByAction.get(action);
    if (!override) return plugin;
    return applyBuiltinOverride(plugin, override);
  });
}

export default applyBuiltinOverrides;
