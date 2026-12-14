import { ipGeolocationDatabaseInfo, lookupIpLocation } from '../lib/ip-geolocation.ts';

const database = ipGeolocationDatabaseInfo();
const examples = ['8.8.8.8','114.114.114.114','2001:4860:4860::8888'].map(ip => lookupIpLocation(ip));
if (examples.some(result => !result)) throw Error('IP归属地库校验失败，IPv4/IPv6示例未能识别');
console.log(JSON.stringify({ database, examples }, null, 2));
