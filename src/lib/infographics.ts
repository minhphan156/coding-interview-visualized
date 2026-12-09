export type Infographic = {
  title: string;
  filename: string;
  alt: string;
  width: number;
  height: number;
  takeaways: readonly string[];
};

export const infographics: readonly Infographic[] = [
  {
    title: "How the Internet Moves Data: Layers 3, 4, & 7",
    filename: "01-internet-data-layers-3-4-7.webp",
    alt: "A postal service analogy explains how application, transport, and network layers move data across the internet.",
    width: 1344,
    height: 756,
    takeaways: [
      "Layer 7 (Application) = the meaning: HTTP request, DNS translation, WebSockets two-way conversation",
      "Layer 4 (Transport) = delivery level: TCP is registered delivery (tracked, resent, in order); UDP is regular mail (fast, no tracking/order guarantee)",
      "Layer 3 (Network) = routing: IP addresses each packet, routers choose the path, best-effort delivery",
      "A browser request uses all three: Layer 7 creates the message, Layer 4 carries it via TCP, Layer 3 routes it to the server's IP",
    ],
  },
  {
    title: "The Journey of a Web Request",
    filename: "02-journey-of-a-web-request.jpeg",
    alt: "A web request travels through DNS, a TCP and TLS connection, a load balancer, backend servers, and a database before the response returns to the browser.",
    width: 1344,
    height: 756,
    takeaways: [
      "DNS translates a domain name into an IP address so the browser can locate the service.",
      "A TCP connection carries the request, while TLS encrypts communication between the browser and server.",
      "The browser sends an HTTP request; a load balancer directs it to a healthy backend server, which can query a database.",
      "The server returns an HTTP response to the browser. HTTP describes the request and response; REST is an API design convention.",
    ],
  },
];

export function moveGalleryIndex(index: number, delta: number, count: number): number {
  return Math.max(0, Math.min(count - 1, index + delta));
}
