const files = new Map()
let fail = false
module.exports = {
 files, failNextWrite() { fail = true }, documentDirectory: 'file:///documents/',
 async getInfoAsync(uri) { return { exists: files.has(uri), modificationTime: 1 } },
 async readAsStringAsync(uri) { if (!files.has(uri)) throw Error('missing'); return files.get(uri) },
 async writeAsStringAsync(uri, value) { if (fail) { fail = false; throw Error('write failed') }; files.set(uri, value) },
 async makeDirectoryAsync() {}, async moveAsync({from,to}) { files.set(to, files.get(from)); files.delete(from) },
 async deleteAsync(uri) { files.delete(uri) },
 async readDirectoryAsync(uri) { return [...files.keys()].filter(k=>k.startsWith(uri)).map(k=>k.slice(uri.length)) }
}
