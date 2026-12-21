import Head from "next/head";
import HomePage from "@/src/HomePage";

export default function Home() {
  return (
    <div>
      <Head>
        <title>Sports Odds</title>
      </Head>
      <main>
        <HomePage />
      </main>
    </div>
  );
}
