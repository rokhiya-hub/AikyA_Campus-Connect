import {createServer} from 'node:http';
import {serveGame} from './static.mjs';

const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--port')) {
  console.error('Usage: npm run dev -- --port 3000');
  process.exit(1);
}
const port = args.length ? Number(args[1]) : 3000;
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error('Port must be an integer between 0 and 65535.');
  process.exit(1);
}
const server = createServer(serveGame);
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE'
    ? 'Port is busy. Try npm run dev -- --port 3001'
    : error.message);
  process.exit(1);
});
server.listen(port, '127.0.0.1', () => {
  console.log('Aditya Drive is ready at http://127.0.0.1:' + server.address().port + '/');
  console.log('Press Ctrl+C to stop.');
});
