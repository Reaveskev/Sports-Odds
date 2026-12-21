import Head from "next/head";
import "@/styles/globals.css";

export default function App({ Component, pageProps }) {
  return (
    <>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta
          name="description"
          content="Live scores, standings and news for the NFL, NBA, WNBA, MLB, NHL and college sports"
        />
      </Head>
      <Component {...pageProps} />
    </>
  );
}
