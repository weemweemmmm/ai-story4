export const metadata = { title: "AI Story Maker" };
export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@700&display=swap" />
      </head>
      <body style={{ margin: 0, fontFamily: "sans-serif", background: "#0b0b10", color: "#fff" }}>{children}</body>
    </html>
  );
}
