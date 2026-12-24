"use client";

import Script from "next/script";
import { usePathname, useSearchParams } from "next/navigation";

// use only in Layout component
const GoogleAnalytics = ({
  strategy = "beforeInteractive",
}: {
  strategy?: "beforeInteractive";
}) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  return (
    <>
      <Script
        strategy={strategy}
        src={`https://www.googletagmanager.com/gtag/js?id=G-Z9970NJJKX`}
      />

      <Script id="" strategy={strategy}>
        {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', 'G-Z9970NJJKX', {
              page_path: '${`${pathname}?${searchParams}`}',
              });
          `}
      </Script>
    </>
  );
};

export default GoogleAnalytics;
