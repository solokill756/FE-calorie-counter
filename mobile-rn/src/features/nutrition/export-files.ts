import { File, Paths } from 'expo-file-system';

const prefix = 'nutrition-';

function attempt(remove: () => void) {
  try {
    remove();
  } catch {
    // What stays is tried again before the next export.
  }
}

/** Not right after sharing: on Android the other app may still have to read the file. */
export function clearExports() {
  attempt(() => Paths.cache.list().forEach((item) => {
    if (item.name.startsWith(prefix) && item.name.endsWith('.csv')) attempt(() => item.delete());
  }));
}

export function createExport(period: string, csv: string) {
  clearExports();
  const file = new File(Paths.cache, `${prefix}${period}-${Date.now()}.csv`);
  file.create();
  file.write(csv);
  return file.uri;
}
