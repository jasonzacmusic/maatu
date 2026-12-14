import { ImageResponse } from "next/og";

export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    <div style={{display:"flex",width:"100%",height:"100%",background:"#14192b",padding:76,flexDirection:"column",color:"#fff5e1",justifyContent:"space-between"}}>
      <div style={{display:"flex",fontSize:42,color:"#91e5cb"}}>Maatu · Kolkata</div>
      <div style={{display:"flex",flexDirection:"column",alignItems:"flex-start"}}>
        <div style={{display:"flex",fontSize:82,letterSpacing:-3}}>Learn spoken Bengali</div>
        <div style={{display:"flex",fontSize:58,background:"#ffbd70",color:"#211a3a",borderRadius:30,padding:"12px 32px",marginTop:20}}>Nomoshkar! Kemon achhen?</div>
      </div>
      <div style={{display:"flex",fontSize:32}}>Nathaniel School of Music</div>
    </div>, {width:1200,height:630}
  );
}
