// Validate untrusted backup data before creating any files.
function validateBackup(data){
  if(!data||data.format!=='kagenote-backup'||data.version!==1||!Array.isArray(data.spaces)||data.spaces.length<1||data.spaces.length>5)throw Error('Invalid backup format or space count.');
  const ids=new Set();
  for(const entry of data.spaces){
    const s=entry?.space;if(!s||typeof s.id!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(s.id)||ids.has(s.id)||typeof s.title!=='string'||!s.title.trim()||s.title.length>100||!Number.isSafeInteger(s.revision)||s.revision<0||typeof entry.content!=='string'||!Array.isArray(entry.history)||entry.history.length>1000)throw Error('Invalid space or duplicate ID.');ids.add(s.id);
    if (entry.detachedHistory !== undefined && (!Array.isArray(entry.detachedHistory) ||
        entry.detachedHistory.some(archive => !archive || !Number.isSafeInteger(archive.revision) ||
          archive.revision < 0 || !Array.isArray(archive.history) ||
          archive.history.some(row => !row || typeof row !== 'object' || !row.diff)))) {
      throw Error('Invalid detached workspace history.');
    }
    let current = entry.content;
    let revision = s.revision;
    for (const h of entry.history) {
      if (!Number.isSafeInteger(h?.revision) || h.revision < 0 || h.revision >= revision ||
          (h.fromRevision ?? h.revision + 1) !== revision ||
          typeof h.time !== 'string' || !Number.isFinite(Date.parse(h.time))) {
        throw Error('Invalid history or revision chain.');
      }
      current = applyDiff(current, h.diff);
      revision = h.revision;
    }
  }
  const v=data.settings;if(!v||!['left','right'].includes(v.side)||!Number.isFinite(v.width)||v.width<280||v.width>600||!Number.isFinite(v.hover)||v.hover<0||v.hover>5000||!Number.isFinite(v.hide)||v.hide<0||v.hide>5000||!Array.isArray(v.chord)||v.chord.length!==2||v.chord.some(x=>typeof x!=='string'||!/^[a-z]$/.test(x))||v.chord[0]===v.chord[1]||!Array.isArray(v.zones)||v.zones.some(x=>!['top-left','top-center','top-right','middle-left','middle-right','bottom-left','bottom-center','bottom-right'].includes(x)))throw Error('Invalid settings.');
  for (const [key, max, step] of [['historyHours', 999, 1], ['historyMinutes', 55, 5]]) {
    if (v[key] !== undefined && (!Number.isInteger(v[key]) || v[key] < 0 || v[key] > max || v[key] % step !== 0)) {
      throw Error('Invalid history interval.');
    }
  }
  if(v.verticalPosition!==undefined&&!['top','bottom'].includes(v.verticalPosition))throw Error('Invalid vertical position.');
  if(v.startupWorkspace!==undefined&&!['last','0','1','2','3','4'].includes(v.startupWorkspace))throw Error('Invalid startup workspace.');
  if(v.startupView!==undefined&&!['editor','preview'].includes(v.startupView))throw Error('Invalid startup view.');
  for(const key of ['edgeDisableChord','edgeEnableChord'])if(v[key]!==undefined&&(!Array.isArray(v[key])||v[key].length<2||v[key].length>4||v[key].some(x=>typeof x!=='string'||!/^[a-z]$/.test(x))||new Set(v[key]).size!==v[key].length))throw Error('Invalid edge shortcut.');
  if(v.theme!==undefined&&!['light','dark','system'].includes(v.theme))throw Error('Invalid theme.');for(const [key,min,max] of [['depth',2,32],['length',16,200],['retention',1,1000]])if(v[key]!==undefined&&(!Number.isInteger(v[key])||v[key]<min||v[key]>max))throw Error('Invalid '+key+'.');return data;
}
