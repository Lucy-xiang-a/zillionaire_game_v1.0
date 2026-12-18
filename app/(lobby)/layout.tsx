import "./lobby.css";
export default function LobbyLayout({children}: {children: React.ReactNode}) {
  return <div className="lobby-stage">{children}</div>;
}
