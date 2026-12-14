import express from 'express'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import shuttles from './server/shuttles.js'

const app = express()
const server = createServer(app)
const dev = process.argv.includes('--dev')
const port = Number(process.env.PORT || 3000)

app.disable('x-powered-by')
app.use('/api', shuttles, (_req, res) => res.status(404).json({ error: 'Unknown endpoint' }))

if (dev) {
  const { createServer: createViteServer } = await import('vite')
  const vite = await createViteServer({
    server: {
      middlewareMode: true,
      hmr: { server },
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/server/**'] },
    },
  })
  app.use(vite.middlewares)
} else {
  app.use(express.static(fileURLToPath(new URL('./dist', import.meta.url))))
}

server.listen(port, process.env.HOST || (dev ? 'localhost' : '0.0.0.0'), () => {
  console.log(`MapsNIT running at http://localhost:${port}`)
})
