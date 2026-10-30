const escapeHtml=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));

/** Keep catalog names intact while allowing line breaks at their authored separators. */
export function battleSkillName(name:string){
 const words=name.split('・');
 return words.map((word,index)=>`<span class="skill-word">${escapeHtml(word)}${index<words.length-1?'・':''}</span>${index<words.length-1?'<wbr>':''}`).join('');
}
