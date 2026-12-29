/** A minimal ZIP writer: deflated entries, UTF-8 names, forward slashes. */
import { crc32, deflateRawSync } from 'node:zlib';

const UTF8_FLAG = 0x0800;
const VERSION = 20;
const DEFLATE = 8;

function dosDateTime(date) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, day };
}

/** Fields shared by the local and central headers. */
function writeCommon(header, offset, entry) {
  header.writeUInt16LE(VERSION, offset);
  header.writeUInt16LE(UTF8_FLAG, offset + 2);
  header.writeUInt16LE(DEFLATE, offset + 4);
  header.writeUInt16LE(entry.time, offset + 6);
  header.writeUInt16LE(entry.day, offset + 8);
  header.writeUInt32LE(entry.crc, offset + 10);
  header.writeUInt32LE(entry.packed.length, offset + 14);
  header.writeUInt32LE(entry.size, offset + 18);
  header.writeUInt16LE(entry.name.length, offset + 22);
}

/** @param {{ name: string, data: Buffer }[]} files */
export function createZip(files, now = new Date()) {
  const { time, day } = dosDateTime(now);
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const file of files) {
    const entry = {
      name: Buffer.from(file.name, 'utf8'),
      packed: deflateRawSync(file.data, { level: 9 }),
      size: file.data.length,
      crc: crc32(file.data),
      time,
      day,
    };
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    writeCommon(local, 4, entry);
    locals.push(local, entry.name, entry.packed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(VERSION, 4);
    writeCommon(central, 6, entry);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, entry.name);
    offset += local.length + entry.name.length + entry.packed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}
