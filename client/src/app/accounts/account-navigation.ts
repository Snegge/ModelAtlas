export function accountReturnUrl(target: string | null): string {
  return target?.startsWith("/") &&
    !target.startsWith("//") &&
    !target.includes("\\") &&
    !/^\/(?:login|register|verify|reset|forgot)(?:[/?#]|$)/.test(target) &&
    !/[\u0000-\u001f]/.test(target)
    ? target
    : "/";
}
