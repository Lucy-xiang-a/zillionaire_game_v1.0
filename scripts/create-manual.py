"""Create the seven-page, illustrated offline gameplay guide. No game code changes."""
from pathlib import Path
from io import BytesIO
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor, Color, white
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT.parents[1] / 'zillionaire_离线版' / '超级地产大亨_玩法说明书.pdf'
OUT.parent.mkdir(parents=True, exist_ok=True)
pdfmetrics.registerFont(TTFont('Round', r'C:\Windows\Fonts\SIMYOU.TTF'))
pdfmetrics.registerFont(TTFont('Body', r'C:\Windows\Fonts\Deng.ttf'))
pdfmetrics.registerFont(TTFont('Bold', r'C:\Windows\Fonts\Dengb.ttf'))
W,H=A4
INK='#57351F'; BLUE='#E87932'; SOFT='#876852'; SKY='#FFF2E4'; LINE='#F5D9BF'; LIGHT='#FFFAF5'
c=canvas.Canvas(str(OUT), pagesize=A4, pageCompression=1)
c.setTitle('超级地产大亨 · 玩法说明书')
c.setAuthor('超级地产大亨')
c.setSubject('橙白卡通版 · 游戏玩法与离线使用指南')
box_bounds=[]

def rr(x,y,w,h,fill='white',stroke=None,r=16):
    c.setFillColor(HexColor(fill)); c.setStrokeColor(HexColor(stroke or fill))
    c.roundRect(x,H-y-h,w,h,r,stroke=bool(stroke),fill=1)

def text(x,y,s,size=11,font='Body',color=INK):
    c.setFont(font,size); c.setFillColor(HexColor(color)); c.drawString(x,H-y-size*.85,s)

def para(x,y,w,s,size=10.8,color=SOFT,font='Body',maxh=None):
    style=ParagraphStyle('p',fontName=font,fontSize=size,leading=size*1.55,textColor=HexColor(color),wordWrap='CJK',spaceAfter=0)
    p=Paragraph(s,style); _,h=p.wrap(w,1000)
    if maxh is not None and h>maxh: raise ValueError(f'Content exceeds box: {s[:30]} {h}>{maxh}')
    p.drawOn(c,x,H-y-h); return h

def cloud(x,y,scale=1):
    c.setFillColor(white)
    for dx,dy,r in [(0,0,16),(19,-8,22),(44,1,17),(23,8,21)]:c.circle(x+dx*scale,H-(y+dy*scale),r*scale,stroke=0,fill=1)

def dice(x,y,s=48):
    rr(x+3,y+5,s,s,'#F5D2B6',r=12); rr(x,y,s,s,'#FFFFFF','#F9D9BD',12)
    c.setFillColor(HexColor('#F2914C'))
    for u,v in [(.28,.28),(.72,.28),(.5,.5),(.28,.72),(.72,.72)]:c.circle(x+s*u,H-(y+s*v),s*.065,stroke=0,fill=1)

def house(x,y,s=48):
    rr(x+7,y+22,s-14,s-22,'#F8B47B',r=6)
    p=c.beginPath();p.moveTo(x,H-(y+26));p.lineTo(x+s/2,H-y);p.lineTo(x+s,H-(y+26));p.close()
    c.setFillColor(HexColor('#EB8139'));c.drawPath(p,fill=1,stroke=0)
    rr(x+s*.4,y+s*.6,s*.2,s*.4,'#FFFFFF',r=2)

def coin(x,y,s=38):
    c.setFillColor(HexColor('#FCE4CE'));c.circle(x+s/2+2,H-y-s/2-3,s/2,fill=1,stroke=0)
    c.setFillColor(HexColor('#FFD5A7'));c.circle(x+s/2,H-y-s/2,s/2,fill=1,stroke=0)
    c.setStrokeColor(HexColor('#EEA96F'));c.circle(x+s/2,H-y-s/2,s*.36,fill=0,stroke=1)
    text(x+s*.32,y+s*.23,'¥',s*.45,'Bold',BLUE)

def base(n,kicker,title,subtitle):
    c.setFillColor(HexColor(SKY)); c.rect(0,0,W,H,fill=1,stroke=0)
    cloud(455,49,.9);cloud(-15,715,.9)
    rr(22,22,W-44,H-44,'#FFFFFF',r=28)
    rr(39,39,77,22,'#FFE5CD',r=11);text(51,45,'玩法说明书',9,'Bold',BLUE)
    text(130,44,'超级地产大亨',11,'Bold',BLUE)
    text(40,78,title,27,'Round')
    house(489,76,40)
    para(41,115,W-82,subtitle,10.6)
    text(40,H-51,'超级地产大亨  /  橙白卡通版',8.3,'Body',SOFT)
    text(W-89,H-51,f'{n:02d} / 07',9,'Bold',BLUE)
    c.setStrokeColor(HexColor(LINE));c.line(40,64,W-40,64)

def label(y,num,title):
    rr(40,y,28,26,'#FFE5CD',r=10);text(46,y+6,num,11,'Bold',BLUE);text(79,y+3,title,16,'Round')

def card(x,y,w,h,title,body,fill=LIGHT):
    rr(x,y+3,w,h,'#F8E8DA',r=16);rr(x,y,w,h,fill,LINE,16)
    text(x+15,y+15,title,13,'Bold');para(x+15,y+39,w-30,body,10.5,maxh=h-48)

def end():c.showPage()

# 1 / Welcome and the complete turn sequence.
base(1,'START','把每一步，变成你的城市','选择喜欢的棋子，与电脑或在线好友轮流行动。先熟悉这四步，就能轻松开局。')
rr(40,151,515,111,'#FFF2E4',LINE,20)
text(59,168,'每人起始现金',11,'Bold',SOFT);text(58,192,'¥15,000',31,'Bold',BLUE)
text(275,169,'怎样获胜',12,'Bold');para(275,193,213,'现金达到 <b>¥50,000</b>，<br/>或其余玩家全部破产。',13,INK,maxh=55)
coin(490,176,40)
label(286,'01','一个回合，完成四步')
steps=[('1  掷骰','轮到你时，骰子先放大。点击地图中央骰子，等待转动、落稳和收回。'),('2  移动','棋子按点数自动逐格跳跃。移动结束后，镜头会聚焦当前落点。'),('3  结算','按实际落点选择购买或升级，支付租金，或处理新闻、运气事件。'),('4  交棒','完成本回合结算后，点击“结束回合”。电脑会自行完成它的行动。')]
for i,(t,b) in enumerate(steps):card(40+(i%2)*264,329+(i//2)*132,251,116,t,b)
label(610,'02','开局前的小准备')
para(42,652,345,'登录后选“单人模式”，填写名称，选择棋子颜色、1-3 名电脑和难度。新对局默认 1x 速度；可在允许操作时切换 2x。<br/><br/>联机固定 1x；离线版仅支持单人。资金、租金与事件结果由系统结算。购买和升级始终以棋子本次实际落点为准，查看其他格子不会改变行动。',11,maxh=114)
dice(432,670,66)
end()

# 2 / Deeds, city ownership, upgrades and financing.
base(2,'PROPERTY','让城市为你积累财富','点一整个地产格子，都能查看原版地契；城市名、图片和边框同样可以点。')
label(151,'03','到达城市后的三种选择')
for i,(t,b) in enumerate([('未被购买','现金足够时可以购买，买入为 0 级空地；也可以跳过购买。'),('自己的城市','再次停在自己的城市可提升 1 级，最高 3 级；抵押或满级时不能升级。'),('别人的城市','按当前等级自动付租。地产已抵押，或地主被送入监狱处于限制期时，本次免租。')]):
    card(40+i*175,191,165,136,t,b)
label(353,'04','沈阳示例：从空地到三级')
para(42,395,355,'购买价 <b>¥2,400</b>，每次升级费 <b>¥1,000</b>。买入当回合不能立即升级，下次再停到自己的城市时，才能升级。',11,maxh=56)
for i,(lev,rent) in enumerate([('空地 / 0级','¥200'),('1级','¥1,200'),('2级','¥3,000'),('3级','¥6,500')]):
    x=41+i*87;rr(x,466,80,65,'#FFF2E4',r=11);text(x+10,478,lev,10,'Body',SOFT);text(x+8,502,rent,14,'Bold',BLUE)
para(42,544,347,'上方金额为对手到达时的租金。灰色边框代表未购买，玩家颜色代表所有权，立体建筑表示等级。',10.3,maxh=50)
img=Image.open(ROOT/'public/game/properties/property-shenyang.webp').convert('RGB');buf=BytesIO();img.save(buf,format='PNG');buf.seek(0)
from reportlab.lib.utils import ImageReader
c.drawImage(ImageReader(buf),411,H-563,120,185,mask='auto')
label(603,'05','看牌、收回与资金周转')
para(42,645,510,'<b>查看地契：</b>点击地产，卡片从对应格子抽出；再点同格或卡片非按钮区域即可收回。翻面和抵押、赎回按钮独立操作。“我的地契”支持点牌查看，牌多时可左右滑动换组。<br/><br/><b>抵押与赎回：</b>抵押保留等级，但暂停收租；投资项目不能抵押。赎回费用为“抵押额 + 购买价的 10%”。例如沈阳抵押得 ¥1,200，赎回需 ¥1,440。是否可抵押以界面按钮为准。',10.7,maxh=117)
end()

# 3 / Special tiles and all seven investments.
base(3,'TILES','每个落点，都有新机会','特殊格自动结算；投资项目各有专属效果，不能按普通城市等级理解。')
label(151,'06','特殊棋格速查')
rows=[('起点','经过或正好停在起点，获得 ¥3,000。'),('公园','获得 ¥300。'),('证券中心','每持有 1 项投资项目，获得 ¥500。'),('税务中心','每块城市地产缴税 ¥300；投资项目达到 2 项，再缴 ¥1,000。'),('入狱','立即移到监狱，跳过下次行动；限制期间不能收租或获得奖励。'),('监狱','普通到达或探访不受限制，仍可正常收租和领取奖励。')]
for i,(t,b) in enumerate(rows):
    y=190+i*36;rr(40,y,515,32,'#FFF5EB' if i%2==0 else '#FFFFFF',r=9);text(51,y+8,t,11,'Bold',BLUE);para(128,y+7,415,b,9.8,maxh=23)
label(431,'07','七项投资项目，各有专属效果')
transport='同主运输 1 / 2 / 3 项时，收费 ¥500 / ¥1,000 / ¥2,000。'
items=[('建筑公司','¥4,000','持有时，自己的城市从空地升至 1 级免费。'),('电视台','¥3,500','任何玩家到达新闻格时，持有者获得 ¥200。'),('大陆运输','¥3,000',transport),('航空运输','¥3,000',transport),('大洋运输','¥3,000',transport),('核能发电站','¥3,500','基础 ¥500；对方最高地产为 2 / 3 级时，总收费 ¥1,000 / ¥1,500。'),('污水处理厂','¥3,500','基础 ¥500；对方每满 5 块城市地产，再加收 ¥500。')]
rr(40,471,515,28,'#E87932',r=9);text(51,479,'项目',10,'Bold','#FFFFFF');text(149,479,'售价',10,'Bold','#FFFFFF');text(226,479,'效果',10,'Bold','#FFFFFF')
for i,(t,p,b) in enumerate(items):
    y=503+i*33;rr(40,y,515,31,'#FFF4E9' if i%2==0 else '#FFFFFF',r=7);text(51,y+8,t,10.3,'Bold');text(149,y+8,p,10.3,'Body',BLUE);para(226,y+5,318,b,9.4,maxh=30)
para(43,747,505,'持有建筑公司不等于免费买地；只有自己的城市从 0 级升至 1 级免费，后续升级仍按地契收费。',9.7,BLUE,maxh=32)
end()

# 4 / Events, debt, controls and offline access.
base(4,'PLAY','安心操作，轻松继续','事件与资金结算都有提示。离线版保留同样的棋盘、AI、规则与声音功能。')
label(151,'08','新闻与运气：抽一张，处理结果')
para(43,194,509,'两副牌各有 12 张。到达新闻或运气格后，点击扇形牌堆中任意一张，等待抽出、翻面，再按牌面处理收款、付款或地产升降级。需要选择地产时，点击弹窗中的合法目标。',11,maxh=60)
rr(40,263,515,66,'#FFF2E4',r=14)
text(55,279,'+ 金额',15,'Bold','#278656');text(163,281,'表示收入',10.5)
text(286,279,'- 金额',15,'Bold','#D15C54');text(396,281,'表示支出',10.5)
para(55,306,484,'等待结算完成后，点击“收起卡牌，继续回合”。有债务时须先筹款支付。',10,maxh=20)
label(351,'09','现金不足：筹款、偿还或破产')
para(43,393,510,'需要付款而现金不足时，按提示抵押可用城市。筹够后系统自动偿还；仍付不起、且没有可抵押地产时，才能“宣告破产”：现金清零，全部地契归还银行。<br/>不要只看现金余额，也要留意即将支付的租金和手中的可抵押地产。',10.8,maxh=72)
label(486,'10','离线版：双击就能玩的桌游')
rr(40,527,515,72,'#FFF2E4',LINE,15)
text(56,543,'首次测试账户  admin',14,'Bold',BLUE);text(56,568,'首次测试密码  admin123',14,'Bold',BLUE)
para(43,614,510,'<b>打开：</b>双击“开始游戏.html”，使用 Windows Edge 或 Chrome 打开。登录后设置新对局；有有效存档时可继续。详细登录步骤见第 5 页。离线账户与站点账户独立，改名或改密仅影响当前浏览器离线版。<br/><br/><b>保存：</b>正常情况下自动保存。退出登录不删除对局；更换浏览器、移动文件或清除浏览器数据，可能找不到旧存档。若浏览器禁止本地保存，仍可玩本次游戏，但关闭后无法自动恢复。<br/><br/><b>声音与视角：</b>首次操作后启用声音；可在“声音设置”独立调节音乐与音效。镜头跟随、俯仰和缩放沿用游戏工具栏；手机可在顶部菜单找到新对局与设置。',10,maxh=165)
end()
# 5 / Detailed local sign-in, account changes and safe return.
base(5,'ACCOUNT','登录与账号，一步一步来','本页说明离线版操作。离线账号与网站账号独立，请使用当前浏览器中保存的资料。')
rr(40,151,515,70,'#FFF2E4',LINE,18)
text(56,165,'首次测试账户：admin',15,'Bold',BLUE)
text(56,190,'首次测试密码：admin123',15,'Bold',BLUE)
text(348,180,'仅适用于尚未修改的离线账号',9.5,'Body',SOFT)
label(241,'11','首次登录：从文件到棋盘')
para(43,279,510,'<b>① 打开文件：</b>双击“开始游戏.html”；如果没有用浏览器打开，右键选择“打开方式”，再选 Edge 或 Chrome。无需安装游戏，也不需要联网。<br/><b>② 填写资料：</b>在“游戏账号”输入 admin，在“登录密码”输入 admin123，均为小写，不要在密码前后加空格。点密码框旁的眼睛，可检查输入内容。<br/><b>③ 进入游戏：</b>可选勾选“记住我”，再点橙色“进入游戏”。“记住我”只记住账号名，不会记住密码，也不等于自动登录。<br/><b>④ 选择对局：</b>登录后在模式大厅选择“单人模式”。填写名称、选择棋子颜色、电脑数量和难度，再点“开始游戏”。已有存档时，可点“继续上次对局”；新建对局会替换原来的本机对局。',10.2,maxh=135)
label(429,'12','修改账号或密码：在游戏内操作')
para(43,467,510,'<b>① 找到入口：</b>进入游戏后，打开底部“账号设置”；手机屏幕较窄时，可从顶部游戏菜单进入。<br/><b>② 确认身份：</b>在“账号”中填写要使用的名字，并输入“当前密码”。首次未修改时，当前密码就是 admin123。<br/><b>③ 填写新密码：</b>新密码需 8-128 位，在“确认新密码”再输入一遍，两处必须一致；如果只改账号名，两项新密码都留空。<br/><b>④ 保存资料：</b>点击“保存更改”，看到更新成功提示后再离开。下次使用新账号、新密码登录；仅改账号时仍用原密码。修改后，默认测试资料不再作为备用入口。',10.2,maxh=135)
label(617,'13','退出、再次登录与常见问题')
para(43,655,510,'<b>退出：</b>在“账号设置”点“退出登录”，回到登录页。退出不会删除本机对局；重新登录后点“继续上次对局”即可接着玩。关闭文件后再打开，也需要重新登录。<br/><b>登录失败：</b>先检查大小写、密码空格和是否已经改过资料。离线版不使用网站密码；“演示账号 / 账号说明”只显示提示，不会找回或重置密码。',10.1,maxh=80)
rr(40,740,515,39,'#FFF2E4',r=10)
para(51,747,493,'请妥善保存修改后的资料。账号和存档只在当前浏览器本地保留；移动文件、换浏览器或清理数据可能找不到旧资料，不建议靠清理数据解决登录问题。',9.3,INK,maxh=30)
end()
# 6 / Rooms and cooperative setup.
base(6,'ONLINE','好友同桌，从房间开始','在线站点支持真实多人；离线 HTML 仅支持单人，不能用离线存档加入在线比赛。')
label(151,'14','先登录，再邀请好友')
para(43,192,508,'<b>打开链接：</b>邀请人把游戏链接和一组测试账号、密码发给每位好友。直接打开链接，在“游戏账号”和“登录密码”中填写收到的资料，点“进入游戏”，无需登录 ChatGPT。<br/><b>一人一号：</b>请用不同的游戏账号入房，座位和联机战绩按账号区分。房间码用于登录后加入好友的房间，不是登录密码。离线版的账号与在线账号互不通用。',10.8,maxh=100)
label(317,'15','创建或加入一个好友房间')
card(40,358,250,119,'房主：创建房间','填写联机昵称，点击“创建好友房间”，复制邀请链接或分享 8 位房间码。')
card(305,358,250,119,'好友：输入房间码','完成登录后输入 8 位房间码，再点加入；使用邀请链接时，登录后会保留房间码。')
label(503,'16','选色、准备与开始')
para(43,545,508,'<b>选棋子：</b>红、绿、蓝、黄四种颜色，每个座位都不同。先选成功者占用颜色，其他人改选空余颜色。房主可添加或移除电脑，总座位最多 4 个。<br/><b>准备：</b>至少两位真人，各自点击“我准备好了”。成员、颜色或设置变化后，需要重新准备。全部准备后，由房主点“开始对局”。<br/><b>行动：</b>每局随机决定先后顺序，颜色不决定先手。轮到你才可掷骰、买地和抽牌；等待时仍可查看地图与地契。镜头、俯仰、缩放和声音只影响自己。',10.8,maxh=150)
rr(40,721,515,50,'#FFF2E4',r=14)
para(54,733,485,'每个账号只能占据一个未结束联机房间。再次登录时优先点“返回联机房间”；已经开始的房间只允许原成员重连。',10.2,maxh=36)
end()
# 7 / Recovery and standings.
base(7,'RESULTS','安心重连，记录每次胜负','资金和结果由服务器统一结算；刷新、切后台或网络抖动不会重新掷骰。')
label(151,'17','断线与托管，一眼看懂')
items=[('断线不足 60 秒','原座位保留，重新连接即可恢复。'),('断线达到 60 秒','标准电脑临时接管；已开始的回合完成后，下次轮到自己再恢复操作。'),('决策超过 120 秒','最后 30 秒提醒，超时由标准电脑完成本回合；抵押不重置倒计时。'),('主动退出房间或登录','确认后永久交给电脑，本局不能接管回来；完成时记退出及败局。'),('全体真人离线','后续行动暂停；24 小时内可恢复，超过后作废且不计胜负。')]
for i,(title,body) in enumerate(items):
 y=193+i*61;rr(40,y,515,55,'#FFF5EB' if i%2==0 else '#FFFFFF',r=12);text(53,y+9,title,11,'Bold',BLUE);para(53,y+28,489,body,9.7,maxh=26)
label(518,'18','本局排名与累计战绩')
para(43,559,508,'<b>本局：</b>胜者第一；其他未破产玩家按净资产、现金排序，均相同则并列。破产玩家越晚淘汰越靠前。电脑也参与本局排名。<br/><b>单人：</b>战绩仅保存在当前浏览器，展示场次、胜场、胜率及近期记录，不上传到联机好友榜。<br/><b>联机：</b>至少两名真人开始、正常结束的比赛才计入。好友榜只显示与你完成过比赛的人，按胜场、胜率、场次排序。临时托管仍属于本人；主动退出后电脑代打获胜，不给退出者增加胜场。<br/><b>再来一局：</b>房主可保留房间和颜色再开；所有真人重新准备，每局重新随机行动顺序。',10.5,maxh=157)
rr(40,738,515,39,'#FFF2E4',r=12)
para(53,746,489,'换设备时可在原房间选择“在此设备操作”；其他设备只能查看。改名或改密不会重置在线身份和历史战绩。',9.5,maxh=28)
end()
c.save()
print(OUT)

if __name__=='__main__':
    from pypdf import PdfReader
    reader=PdfReader(OUT)
    assert len(reader.pages)==7
    alltext=''.join(p.extract_text() for p in reader.pages)
    for term in ['¥15,000','¥50,000','admin123','普通到达或探访不受限制','建筑公司','电视台','记住我','确认新密码','继续上次对局','不会找回或重置密码']:
        assert term in alltext, term
    print(f'Validated: {len(reader.pages)} A4 pages; {len(alltext)} extracted characters; {OUT.stat().st_size:,} bytes')
