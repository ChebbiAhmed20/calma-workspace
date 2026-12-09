// Tiny SMTP server for the Playwright run: accepts every email and appends it to an outbox file,
// so e2e tests read the real verification code and never send mail to the outside world.
// Usage: node e2e/smtp-sink.mjs <port> <outbox file>
import { appendFileSync, writeFileSync } from 'node:fs'
import net from 'node:net'

const [port, outbox] = process.argv.slice(2)
writeFileSync(outbox, '') // each run starts with an empty outbox

net
  .createServer((socket) => {
    let to = []
    let data = null // collected message lines while in DATA mode
    let buffer = ''
    const reply = (line) => socket.write(`${line}\r\n`)
    reply('220 calma-e2e')

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      let end
      while ((end = buffer.indexOf('\r\n')) !== -1) {
        const line = buffer.slice(0, end)
        buffer = buffer.slice(end + 2)
        if (data) {
          if (line !== '.') {
            data.push(line.startsWith('..') ? line.slice(1) : line)
            continue
          }
          appendFileSync(outbox, `${JSON.stringify({ to, message: data.join('\n') })}\n`)
          data = null
          to = []
          reply('250 queued')
          continue
        }
        const verb = line.slice(0, 4).toUpperCase()
        if (verb === 'EHLO') socket.write('250-calma-e2e\r\n250 AUTH PLAIN\r\n')
        else if (verb === 'AUTH') reply('235 accepted')
        else if (verb === 'RCPT') {
          to.push(line.replace(/^RCPT TO:\s*<?([^>]*)>?.*$/i, '$1').toLowerCase())
          reply('250 ok')
        } else if (verb === 'DATA') {
          data = []
          reply('354 end with .')
        } else if (verb === 'QUIT') {
          reply('221 bye')
          socket.end()
        } else reply('250 ok') // HELO, MAIL, RSET, NOOP
      }
    })
  })
  .listen(Number(port), '127.0.0.1', () => console.log(`e2e SMTP sink on ${port}`))
