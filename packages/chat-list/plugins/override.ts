import { IChatPlugin } from "chat-list/types/plugin";
import { IAgent } from "chat-list/types/agent";

/**
 * Apply an admin-configured *built-in agent override* (from the enterprise
 * backend `POST /agent/builtin_configs`) onto a built-in plugin instance.
 *
 * Only the data fields listed below are overridden — all behavior methods
 * (onReceive / onQuickReply / onSend / onLoad / fileConfig / render) are left
 * untouched. A field present in the override row is applied only when its
 * trimmed value is non-empty: empty strings are ignored so the built-in
 * default is kept (guards against backend returning "" unintentionally).
 */
export function applyBuiltinOverride(
  plugin: IChatPlugin,
  override: Partial<IAgent>
): IChatPlugin {
  if (!override) return plugin;

  const nonEmpty = (v: unknown): v is string =>
    typeof v === 'string' && v.trim().length > 0;

  if (nonEmpty(override.name)) {
    plugin.name = override.name.trim();
  }
  if (nonEmpty(override.avatar)) {
    // Built-in plugins use an image import; overrides supply an emoji or URL.
    plugin.icon = override.avatar.trim();
  }
  if (nonEmpty(override.description)) {
    plugin.description = override.description.trim();
  }
  if (nonEmpty(override.introduce)) {
    plugin.introduce = override.introduce.trim();
  }
  if (nonEmpty(override.instruction)) {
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
