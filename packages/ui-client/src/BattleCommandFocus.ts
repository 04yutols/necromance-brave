/** Recover a usable command when the chosen skill becomes unavailable after the real action. */
export function battleCommandFallback(root:ParentNode):HTMLButtonElement|undefined {
 for(const selector of ['#zone-console [data-action="act"][data-value="PARRY"]','#zone-console [data-action="act"][data-value="NORMAL"]','.battle-advance','#zone-console [data-battle-open="skills"]']){
  const control=root.querySelector<HTMLButtonElement>(selector);
  if(control&&!control.disabled&&control.getClientRects().length&&!control.closest('[inert]'))return control;
 }
}
