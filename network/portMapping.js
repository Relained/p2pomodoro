const { randomUUID } = require('node:crypto');
const { BlockList, isIPv4 } = require('node:net');
const natUpnp = require('nat-upnp');

const leaseSeconds = 1800;
const nonPublic = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
]) {
  nonPublic.addSubnet(address, prefix);
}

function request(client, method, args, onLateSuccess) {
  return new Promise((resolve, reject) => {
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      reject(new Error(`UPnP ${method} timed out`));
    }, 4500);
    client[method](...args, (error, result) => {
      if (timedOut) {
        if (!error) onLateSuccess?.();
        return;
      }
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(result);
    });
  });
}

function createPortMapping({ port, address, name, onLost, createClient = () => natUpnp.createClient() }) {
  const description = `p2pomodoro-${name}-${randomUUID()}`;
  const options = {
    public: port,
    private: { port, host: address },
    protocol: 'TCP',
    ttl: leaseSeconds,
    description,
  };
  let timer;
  let operation = Promise.resolve();
  let mapped = false;
  let publicIp;

  const run = (task) => {
    const result = operation.then(task);
    operation = result.catch(() => {});
    return result;
  };

  async function unmap() {
    const client = createClient();
    try {
      const entries = await request(client, 'getMappings', []);
      if (entries.some((entry) => entry.description === description && entry.public.port === port &&
        entry.protocol === 'tcp' && entry.private.host === address && entry.private.port === port)) {
        await request(client, 'portUnmapping', [options]);
      }
    } catch (error) {
      console.warn(`UPnP ${name} cleanup failed: ${error.message}`);
    } finally {
      client.close();
    }
  }

  async function map() {
    const client = createClient();
    try {
      const ip = await request(client, 'externalIp', []);
      if (!isIPv4(ip) || nonPublic.check(ip)) throw new Error('UPnP gateway has no public IPv4 address');
      const existing = await request(client, 'getMappings', []);
      if (existing.some((entry) => entry.public.port === port && entry.protocol === 'tcp' &&
        entry.description !== description)) {
        throw new Error('UPnP external port is already mapped');
      }
      await request(client, 'portMapping', [options], () => { void unmap(); });
      mapped = true;
      return ip;
    } finally {
      client.close();
    }
  }

  function open() {
    return run(async () => {
      clearTimeout(timer);
      const ip = await map();
      if (publicIp && publicIp !== ip) throw new Error('UPnP public address changed');
      publicIp = ip;
      timer = setTimeout(() => {
        open().catch(onLost).catch((error) => console.warn(`UPnP ${name} shutdown failed: ${error.message}`));
      }, leaseSeconds * 500);
      timer.unref();
      return ip;
    });
  }

  function close() {
    return run(async () => {
      clearTimeout(timer);
      publicIp = undefined;
      if (!mapped) return;
      mapped = false;
      await unmap();
    });
  }

  return { open, close };
}

module.exports = { createPortMapping };
