import NextAuth, { AuthOptions, User } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { encode } from 'next-auth/jwt'
import { COOKIE_NAME, NEXTAUTH_SECRET } from "@/constants/auth";
import SequelizeAdapter from "@auth/sequelize-adapter"
import Users from '@/models/users'
import db from '@/models/db'
import { Adapter } from "next-auth/adapters";
import { ADMIIN_EMAILS, ADMIIN_PASSWORD } from "@/constants/site";

const adapter = SequelizeAdapter(db, {
    models: {
        User: Users as any
    }
}) as unknown as Adapter;

const options: AuthOptions = {

    debug: false,// process.env.VERCEL_ENV !== "production",
    cookies: {
        sessionToken: {
            name: COOKIE_NAME,
            options: {
                httpOnly: true,
                sameSite: 'lax',
                path: '/',
                secure: true
            }
        }
    },
    session: {
        strategy: 'jwt',

    },
    jwt: {
        // maxAge: 60 * 60 * 24 * 30,
        // You can define your own encode/decode functions for signing and encryption
        async encode(params): Promise<string> {
            const maxAge = 60 * 60 * 24 * 30 * 1000;
            const { token, secret } = params;
            const encodedJWT = await encode({
                token,
                secret: NEXTAUTH_SECRET,
                maxAge
            })
            // console.log(encodedJWT)
            return encodedJWT;
        }
    },
    providers: [
        CredentialsProvider({
            name: "Credentials",
            credentials: {
                username: { label: "Username", type: "text", placeholder: "user name" },
                password: {
                    label: "Password",
                    type: "password",
                    placeholder: "password",
                },
            },
            async authorize(credentials: any, req) {
                if (ADMIIN_EMAILS.includes(credentials.username) && credentials.password === ADMIIN_PASSWORD) {
                    return {
                        name: credentials.username,
                        email: credentials.username,
                    } as User
                }
                return null;
            },
        }),
    ],
    adapter,
    pages: {
        signIn: "/auth/signin",
    },
    callbacks: {
        async redirect({ url, baseUrl }) {

            const baseURL = process.env.NEXTAUTH_URL;

            // Allows relative callback URLs
            if (url.startsWith("/")) return `${baseURL}${url}`
            // Allows callback URLs on the same origin
            else if (new URL(url).origin === baseURL) return url
            return baseURL
        }
    },
    theme: {
        colorScheme: "light", // "auto" | "dark" | "light"
        brandColor: "#4da953", // Hex color code
        logo: "/logo.svg", // Absolute URL to image
        buttonText: "#FFF" // Hex color code
    }
};

const handler = NextAuth(options)

export { handler as GET, handler as POST }