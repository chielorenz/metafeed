// Healthcheck used by kamal-proxy.
export function GET() {
	return new Response('ok');
}
