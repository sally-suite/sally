import React from 'react';

/** True when `icon` can be passed to Avatar / rendered as a Lucide or React component. */
export function isValidIconComponent(icon: unknown): boolean {
  if (icon == null) return false;
  if (typeof icon === 'string') return true;
  if (typeof icon === 'function') return true;
  if (React.isValidElement(icon)) return true;
  if (typeof icon !== 'object') return false;

  const o = icon as Record<string, unknown>;
  if (typeof o.$$typeof === 'symbol') return true;
  if (typeof o.render === 'function') return true;
  if (typeof o.type !== 'undefined' && Object.prototype.hasOwnProperty.call(o, 'props')) {
    return true;
  }
  return false;
}
