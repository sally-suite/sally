import { NextRequest, NextResponse } from "next/server";

// import { checkAccesskey } from "./service/access";


const addCors = async (req) => {
  // const { name, email, picture } = req['token'];
  // req.headers.set('email', email);
  const requestHeaders = new Headers(req.headers);
  // console.log(req.nextauth.token)
  // You can also set request headers in NextResponse.rewrite
  const response = NextResponse.next({
    request: {
      // New request headers
      // nextauth: { token },
      headers: requestHeaders,
    },
  });

  response.headers.set("Access-Control-Allow-Origin", "*");
  response.headers.set(
    "Access-Control-Allow-Methods",
    "GET,POST,PUT,DELETE,OPTIONS"
  );
  response.headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization,request-id"
  );
  return response;
}

export default function middleware(req: NextRequest) {
  // const { name, email, picture } = req['token'];
  // req.headers.set('email', email);
  if (req.method === 'OPTIONS') {
    const requestHeaders = new Headers(req.headers);
    // console.log(req.nextauth.token)
    // You can also set request headers in NextResponse.rewrite
    const response = NextResponse.next({
      request: {
        // New request headers
        headers: requestHeaders,
      },
    });

    response.headers.set("Access-Control-Allow-Origin", "*");
    response.headers.set(
      "Access-Control-Allow-Methods",
      "GET,POST,PUT,DELETE,OPTIONS"
    );
    response.headers.set(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization,request-id"
    );
    return response;
  }
  // req.nextUrl

  // return authMiddleware(req as any);
  return addCors(req);
}
// See "Matching Paths" below to learn more
export const config = {
  matcher: [
    "/api/:path*",
  ],
};
