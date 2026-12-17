'use strict';
// ===== Chủ đề (thế giới) của màn "đấu ngai vị" giữa 2 bot =====
// FILE NÀY GIỐNG HỆT Ở CẢ 2 DỰ ÁN: NMMB/topics.js (bot nhỏ) và NMB/monitoring/rivalTopics.js (bot chính). Sửa 1 nơi thì chép sang nơi kia.
//
// Ý tưởng: trước đây 2 bot chỉ đấu khẩu trong thế giới kiếm hiệp. Giờ mỗi ngày (giờ VN) có 1 chủ đề (kiếm hiệp, cung đấu, công sở,
// học đường, bếp núc, game, vũ trụ, phép thuật, xóm chợ, hải tặc, chị em trong nhà). Chủ đề được chọn NGẪU NHIÊN nhưng theo hạt giống là số ngày
// (xáo từng vòng: hết 1 vòng mới lặp lại, không trùng 2 ngày liền) nên 2 bot tự khớp nhau, không cần nói với nhau.
// Mỗi chủ đề gồm: bối cảnh, bảng "dịch" các chuyện kỹ thuật (reset, nạp dữ liệu…) sang ngôn ngữ của thế giới đó, gợi ý hướng khịa,
// từ vựng để dựng tình huống từng câu, và bộ lọc từ công nghệ (AI lỡ nói "bot/Google Sheet…" thì bỏ, dùng câu có sẵn).
//
// ENV (đặt GIỐNG NHAU ở cả 2 bot, nếu không 2 bot sẽ lệch chủ đề): CHAT_TOPIC (bot nhỏ) / RIVAL_CHAT_TOPIC (bot chính)
//   - bỏ trống hoặc "all": random trong tất cả chủ đề, mỗi ngày 1 chủ đề
//   - "wuxia": ghim 1 chủ đề (như bản cũ); "wuxia,haitac,congso": chỉ random trong các chủ đề này (id sai bị bỏ qua)

const BAN = [
  { label: 'bot', ascii: ['bot'] },
  { label: 'dữ liệu', phrase: ['dữ liệu'] },
  { label: 'Google Sheet', ascii: ['google', 'sheet'], phrase: ['gg\\s?sheet'] },
  { label: 'nạp', phrase: ['nạp'] },
  { label: 'tải', phrase: ['tải xuống'] },
  { label: 'server', ascii: ['server'] },
  { label: 'máy chủ', phrase: ['máy chủ'] },
  { label: 'RAM', ascii: ['ram'] },
  { label: 'deploy', ascii: ['deploy'] },
  { label: 'reset', ascii: ['reset'] },
  { label: 'khởi động lại', phrase: ['khởi động'] },
  { label: 'online/offline', ascii: ['online', 'offline'] },
  { label: 'code', ascii: ['code'] },
  { label: 'API', ascii: ['api'] },
  { label: 'pin', ascii: ['pin'] },
  { label: 'năng lượng', phrase: ['năng lượng'] },
  { label: 'update', ascii: ['update'] },
];

// Mỗi chủ đề:
//   id, label, setting (bối cảnh 1 câu), banKind/tongue (đoạn "KHÔNG dùng từ… hãy dịch sang ngôn ngữ…"), allow (từ trong BAN được phép dùng ở thế giới này),
//   translate (4 dòng "dịch": khởi động lại / dữ liệu / nạp chậm / giữ phòng+ngai), flavor + noShow + noInvent + note (dặn văn phong), scene (cảnh nền),
//   themes (hướng khịa riêng, cộng thêm vào bộ hướng chung), v (từ vựng dựng tình huống từng câu — xem situations()).
const TOPICS = [
  {
    id: 'wuxia',
    label: 'Kiếm hiệp / tiên hiệp',
    setting: 'hai nữ hiệp trưởng thành cùng một bang trong giang hồ võ hiệp/tiên hiệp, ngoài miệng làm cao nhưng đang tán tỉnh nhau',
    banKind: 'đời thường/công nghệ',
    tongue: 'giang hồ',
    allow: [],
    translate: [
      'khởi động lại / đang nạp dữ liệu = đang bế quan luyện công, vận công, đả thông kinh mạch, đột phá cảnh giới, đại chiêu sắp thành; nạp xong = xuất quan, đại thành.',
      'Google Sheet / dữ liệu = bí kíp, bí tịch, võ công bí truyền, thiên thư, quyển trục cổ; mỗi dòng/ô là một chiêu thức hay một tầng tâm pháp.',
      'nạp chậm = công phu còn dang dở, nội lực chưa đủ, hơi tẩu hỏa nhập ma; tiến độ = đã luyện tới tầng mấy, đã thông mấy quyển.',
      'giữ phòng voice = trấn giữ đại sảnh/sơn môn/động phủ của bang; ngai vị trùm bot = ngôi Bang Chủ, bảo tọa.',
    ],
    flavor: 'Giọng giang hồ chỉ là gia vị nhẹ (xưng hô, vài từ như bảo tọa, sơn môn, bế quan),',
    noShow: 'công phu',
    noInvent: 'tên chiêu thức/tuyệt kỹ/bí kíp, không liệt kê tầng, cảnh giới, số cuốn',
    note: 'luyện công/bí kíp',
    scene: 'cảnh giang hồ (trăng, gió, trà nguội)',
    themes: [],
    v: {
      group: 'bang', title: 'Bang Chủ', seat: 'bảo tọa Bang Chủ', seatShort: 'bảo tọa', place: 'đại sảnh', guard: 'trấn giữ đại sảnh',
      leave: 'vào bế quan để vận công hồi phục', leaveShort: 'vào bế quan', awayWord: 'bế quan', awayNow: 'đang bế quan chưa xuất quan được',
      backWord: 'xuất quan', backState: 'công phu đại thành', chores: 'việc bang', calmDay: 'Giữa ngày giang hồ yên ả', practice: 'luyện công',
      noInventShort: 'chiêu thức hay bí kíp',
    },
  },
  {
    id: 'cungdau',
    label: 'Cung đấu hậu cung',
    setting: 'hai nữ quan trưởng thành trong cung cổ, mượn chuyện lễ nghi để ngầm thả thính nhau',
    banKind: 'công nghệ',
    tongue: 'hậu cung cổ trang',
    allow: [],
    translate: [
      'khởi động lại / đang nạp dữ liệu = đang về cung riêng tĩnh dưỡng, uống thuốc bổ, lễ Phật cầu phúc, chép kinh cho tĩnh tâm; nạp xong = hồi cung, khí sắc rạng rỡ.',
      'Google Sheet / dữ liệu = sổ sách trong cung, gia phả, thánh chỉ, cuộn thư cổ, sổ ghi chép của cung nữ; mỗi dòng/ô là một trang sổ hay một điều trong cung quy.',
      'nạp chậm = thân thể còn yếu, chưa hồi sức hẳn, còn mệt mỏi lười biếng; tiến độ = đã khỏe được mấy phần, đã chép xong mấy quyển kinh.',
      'giữ phòng voice = trông coi chính điện/giữ chính cung; ngai vị trùm bot = phượng vị Hoàng Hậu, ghế chủ chính cung.',
    ],
    flavor: 'Giọng cổ trang hậu cung chỉ là gia vị nhẹ (xưng hô, vài từ như phượng vị, chính điện, bệ hạ, tĩnh dưỡng),',
    noShow: 'sủng ái',
    noInvent: 'tên cung điện, phẩm vị hay chức tước khác, không bịa mưu kế hại người',
    note: 'thuốc thang/bệnh tình',
    scene: 'cảnh hậu cung (hoa lê rụng, đèn lồng, trà gừng)',
    themes: ['mượn chuyện lễ nghi để ghé sát chỉnh trâm cài cho đối phương'],
    v: {
      group: 'hậu cung', title: 'Hoàng Hậu', seat: 'phượng vị Hoàng Hậu', seatShort: 'phượng vị', place: 'chính điện', guard: 'trông coi chính điện',
      leave: 'về cung riêng tĩnh dưỡng cho khỏe lại', leaveShort: 'về cung tĩnh dưỡng', awayWord: 'tĩnh dưỡng', awayNow: 'đang tĩnh dưỡng ở cung riêng chưa trở lại chính điện được',
      backWord: 'hồi cung', backState: 'đã khỏe hẳn, khí sắc rạng rỡ', chores: 'việc hậu cung', calmDay: 'Giữa một ngày hậu cung yên ả', practice: 'uống thuốc',
      noInventShort: 'thuốc thang hay mưu kế',
    },
  },
  {
    id: 'congso',
    label: 'Công sở',
    setting: 'hai nữ đồng nghiệp trưởng thành cùng công ty, tán tỉnh nhau giữa giờ làm',
    banKind: 'công nghệ/máy móc',
    tongue: 'công sở',
    allow: ['update'],
    translate: [
      'khởi động lại / đang nạp dữ liệu = đang xin nghỉ phép dưỡng sức, đi công tác xa, bị sếp gọi vào phòng họp kín; nạp xong = nghỉ phép xong, công tác về, đi làm lại.',
      'Google Sheet / dữ liệu = hồ sơ, báo cáo, sổ sách, bảng số liệu của phòng, đống giấy tờ trên bàn; mỗi dòng/ô là một khoản trong báo cáo.',
      'nạp chậm = báo cáo làm chưa xong, giấy tờ còn chất đống, họp mãi chưa ra về; tiến độ = đã duyệt được mấy bộ hồ sơ.',
      'giữ phòng voice = trông phòng làm việc/giữ ghế trưởng phòng lúc người kia vắng mặt; ngai vị trùm bot = ghế Trưởng Phòng, chiếc ghế sếp.',
    ],
    flavor: 'Giọng công sở chỉ là gia vị nhẹ (xưng hô, vài từ như sếp, trưởng phòng, tăng ca, nghỉ phép),',
    noShow: 'thành tích',
    noInvent: 'tên dự án, tên khách hàng, con số doanh thu/chỉ tiêu cụ thể',
    note: 'nghỉ phép/chuyện riêng',
    scene: 'cảnh văn phòng (cà phê nguội, tiếng máy in, đèn tăng ca)',
    themes: [],
    v: {
      group: 'công ty', title: 'Trưởng Phòng', seat: 'ghế Trưởng Phòng', seatShort: 'ghế sếp', place: 'phòng làm việc', guard: 'trông giữ phòng làm việc',
      leave: 'xin nghỉ phép vài hôm để lấy lại sức', leaveShort: 'đi nghỉ phép', awayWord: 'nghỉ phép', awayNow: 'đang nghỉ phép chưa đi làm lại được',
      backWord: 'đi làm lại', backState: 'tràn đầy sức sống', chores: 'việc công ty', calmDay: 'Giữa giờ làm việc rảnh rỗi', practice: 'họp hành',
      noInventShort: 'dự án hay con số cụ thể',
    },
  },
  {
    id: 'hocduong',
    label: 'Học đường',
    setting: 'hai nữ giảng viên trẻ cùng một học viện, tán tỉnh nhau giữa giờ nghỉ',
    banKind: 'công nghệ',
    tongue: 'học đường',
    allow: [],
    translate: [
      'khởi động lại / đang nạp dữ liệu = đang xin nghỉ học vài hôm, đi học thêm, đi thi, xuống phòng y tế nằm nghỉ; nạp xong = đi học lại, khỏe re, thi xong.',
      'Google Sheet / dữ liệu = sổ đầu bài, vở ghi, sách giáo khoa, bảng điểm, tập đề cương; mỗi dòng/ô là một trang vở hay một bài tập.',
      'nạp chậm = bài vở còn dang dở, chưa thuộc bài, chép bài chưa xong; tiến độ = đã học xong mấy chương, đã làm xong mấy bài.',
      'giữ phòng voice = trông lớp, giữ chỗ ngồi đầu lớp; ngai vị trùm bot = ghế Lớp Trưởng, chức đứng đầu lớp.',
    ],
    flavor: 'Giọng học trò chỉ là gia vị nhẹ (xưng hô, vài từ như lớp trưởng, giờ ra chơi, bài tập, sổ đầu bài),',
    noShow: 'điểm số',
    noInvent: 'tên môn học, tên thầy cô, con số điểm cụ thể',
    note: 'bài vở/chuyện nghỉ học',
    scene: 'cảnh trường học (tiếng trống, phấn bảng, hành lang đầy nắng)',
    themes: [],
    v: {
      group: 'lớp', title: 'Lớp Trưởng', seat: 'ghế Lớp Trưởng', seatShort: 'ghế lớp trưởng', place: 'lớp học', guard: 'trông coi lớp học',
      leave: 'xin nghỉ học vài hôm để nghỉ ngơi lấy lại sức', leaveShort: 'xin nghỉ học', awayWord: 'nghỉ học', awayNow: 'đang nghỉ học chưa quay lại lớp được',
      backWord: 'đi học lại', backState: 'khỏe re, tươi tỉnh hẳn', chores: 'việc lớp', calmDay: 'Giữa giờ ra chơi rảnh rỗi', practice: 'ôn bài',
      noInventShort: 'môn học hay điểm số cụ thể',
    },
  },
  {
    id: 'bepnuc',
    label: 'Bếp núc / ẩm thực',
    setting: 'hai nữ đầu bếp trưởng thành chung một gian bếp, tán tỉnh nhau bên bếp lửa',
    banKind: 'công nghệ',
    tongue: 'nhà bếp',
    allow: [],
    translate: [
      'khởi động lại / đang nạp dữ liệu = đang đi chợ sớm chọn nguyên liệu, ủ nước dùng cả đêm, nghỉ giải lao ở bếp phụ, nấu thử món mới; nạp xong = về bếp, nồi nước dùng đã thơm.',
      'Google Sheet / dữ liệu = sổ công thức gia truyền, thực đơn, cuốn sổ ghi gia vị, tủ nguyên liệu; mỗi dòng/ô là một công thức hay một bước nêm nếm.',
      'nạp chậm = nồi hầm chưa nhừ, bột chưa nở, nước dùng chưa ngọt; tiến độ = đã sơ chế/nấu tới đâu rồi.',
      'giữ phòng voice = trông bếp chính, giữ bếp lúc người kia vắng; ngai vị trùm bot = mũ Bếp Trưởng, ghế Bếp Trưởng ở bếp chính.',
    ],
    flavor: 'Giọng nhà bếp chỉ là gia vị nhẹ (xưng hô, vài từ như bếp trưởng, nêm nếm, nồi nước dùng, thực đơn),',
    noShow: 'tay nghề',
    noInvent: 'tên món ăn, công thức, tỉ lệ gia vị cụ thể',
    note: 'đi chợ/nấu nướng',
    scene: 'cảnh nhà bếp (khói bếp, mùi hành phi, nồi nước dùng sôi lục bục)',
    themes: ['mời đối phương nếm thử món và xin một lời khen'],
    v: {
      group: 'nhà hàng', title: 'Bếp Trưởng', seat: 'ghế Bếp Trưởng', seatShort: 'ghế bếp trưởng', place: 'bếp chính', guard: 'trông coi bếp chính',
      leave: 'đi chợ sớm chọn nguyên liệu và nghỉ một chút cho lại sức', leaveShort: 'đi chợ sớm', awayWord: 'đi chợ', awayNow: 'đang đi chợ chưa về bếp được',
      backWord: 'về bếp', backState: 'mang về đầy nguyên liệu tươi', chores: 'việc bếp', calmDay: 'Giữa giờ nghỉ giữa ca rảnh rỗi', practice: 'nấu nướng',
      noInventShort: 'món ăn hay công thức',
    },
  },
  {
    id: 'esports',
    label: 'Game thủ / thi đấu',
    setting: 'hai nữ game thủ trưởng thành chung một đội, tán tỉnh nhau giữa các ván',
    banKind: 'công nghệ',
    tongue: 'game thủ',
    allow: ['server', 'update', 'reset', 'online/offline'],
    translate: [
      'khởi động lại / đang nạp dữ liệu = đang AFK hồi máu, vào phòng tập kín luyện combo, chờ hồi chiêu, ngồi leo rank; nạp xong = quay lại sàn đấu, full máu.',
      'Google Sheet / dữ liệu = cẩm nang chiến thuật, bảng xếp hạng, bản ghi trận đấu, sổ ghi combo của đội; mỗi dòng/ô là một nước đi hay một combo.',
      'nạp chậm = hồi chiêu chưa xong, đang lag, đang loading mãi chưa vào trận; tiến độ = đã luyện được bao nhiêu trận, leo được mấy bậc rank.',
      'giữ phòng voice = giữ phòng chờ/phòng tập của đội, giữ ghế đội trưởng lúc người kia AFK; ngai vị trùm bot = ghế Đội Trưởng, vị trí số 1 của đội.',
    ],
    flavor: 'Giọng game thủ chỉ là gia vị nhẹ (xưng hô, vài từ như rank, AFK, hồi máu, combo, đội trưởng),',
    noShow: 'kỹ năng',
    noInvent: 'tên game, tên tướng/nhân vật, tên giải đấu, con số rank cụ thể',
    note: 'luyện tập/hồi máu',
    scene: 'cảnh phòng tập (tiếng gõ phím, đèn LED, ly trà sữa nguội)',
    themes: [],
    v: {
      group: 'đội', title: 'Đội Trưởng', seat: 'ghế Đội Trưởng', seatShort: 'ghế đội trưởng', place: 'phòng tập của đội', guard: 'trấn giữ phòng tập của đội',
      leave: 'đi AFK hồi máu một lúc để lấy lại phong độ', leaveShort: 'đi AFK hồi máu', awayWord: 'AFK', awayNow: 'đang AFK hồi máu chưa quay lại được',
      backWord: 'quay lại trận', backState: 'full máu, phong độ đỉnh cao', chores: 'việc đội', calmDay: 'Giữa ngày thi đấu rảnh rỗi', practice: 'luyện tập',
      noInventShort: 'tên game hay con số rank',
    },
  },
  {
    id: 'vutru',
    label: 'Phi thuyền / vũ trụ',
    setting: 'hai nữ sĩ quan trưởng thành trên một phi thuyền, tán tỉnh nhau trong ca trực',
    banKind: 'công nghệ đời thường',
    tongue: 'du hành vũ trụ',
    allow: ['năng lượng'],
    translate: [
      'khởi động lại / đang nạp dữ liệu = đang ngủ đông trong buồng hồi phục, hiệu chỉnh động cơ, nhảy qua cổng không gian; nạp xong = thức dậy khỏi giấc ngủ đông, hiệu chỉnh xong.',
      'Google Sheet / dữ liệu = bản đồ sao, nhật ký hành trình, hồ sơ chuyến bay, tinh thể lưu trữ; mỗi dòng/ô là một tọa độ hay một trang nhật ký.',
      'nạp chậm = động cơ còn đang hiệu chỉnh, giấc ngủ đông chưa tỉnh hẳn; tiến độ = đã bay qua mấy cung đường sao, đã quét xong mấy vùng.',
      'giữ phòng voice = trực khoang điều khiển/giữ ghế chỉ huy lúc người kia ngủ đông; ngai vị trùm bot = ghế Thuyền Trưởng, ghế chỉ huy phi thuyền.',
    ],
    flavor: 'Giọng du hành vũ trụ chỉ là gia vị nhẹ (xưng hô, vài từ như thuyền trưởng, khoang điều khiển, ngủ đông, cung đường sao),',
    noShow: 'công nghệ',
    noInvent: 'tên hành tinh, tên phi thuyền, thông số kỹ thuật cụ thể',
    note: 'ngủ đông/hiệu chỉnh',
    scene: 'cảnh vũ trụ (sao trôi, ánh xanh của bảng điều khiển, ly cà phê lơ lửng)',
    themes: ['ví đối phương với quỹ đạo hay vì sao mình luôn hướng tới'],
    v: {
      group: 'phi thuyền', title: 'Thuyền Trưởng', seat: 'ghế Thuyền Trưởng', seatShort: 'ghế chỉ huy', place: 'khoang điều khiển', guard: 'trực khoang điều khiển',
      leave: 'vào buồng ngủ đông để hồi phục sức lực', leaveShort: 'vào buồng ngủ đông', awayWord: 'ngủ đông', awayNow: 'đang ngủ đông chưa thức dậy được',
      backWord: 'thức dậy', backState: 'sức lực đầy đủ, tinh thần sảng khoái', chores: 'việc phi thuyền', calmDay: 'Giữa hành trình yên ả giữa các vì sao', practice: 'hiệu chỉnh',
      noInventShort: 'hành tinh hay thông số cụ thể',
    },
  },
  {
    id: 'phapthuat',
    label: 'Học viện phép thuật',
    setting: 'hai nữ pháp sư trưởng thành ở tháp phép, tán tỉnh nhau',
    banKind: 'công nghệ',
    tongue: 'pháp sư',
    allow: ['năng lượng'],
    translate: [
      'khởi động lại / đang nạp dữ liệu = đang lên tháp nhập định tụ ma lực, ngâm mình trong hồ ma lực, ủ một vạc thuốc; nạp xong = xuống tháp, ma lực tràn đầy.',
      'Google Sheet / dữ liệu = sách phép cổ, ma đạo thư, bản thảo bùa chú; mỗi dòng/ô là một câu thần chú hay một trang sách phép.',
      'nạp chậm = ma lực chưa tụ đủ, vạc thuốc chưa sôi, thần chú chưa thuộc hết; tiến độ = đã đọc xong mấy cuốn sách phép.',
      'giữ phòng voice = trông coi đại sảnh học viện, giữ ngai viện trưởng; ngai vị trùm bot = ghế Viện Trưởng, ngai pháp sư trên đỉnh tháp.',
    ],
    flavor: 'Giọng pháp sư chỉ là gia vị nhẹ (xưng hô, vài từ như viện trưởng, tháp phép, nhập định, ma lực),',
    noShow: 'phép thuật',
    noInvent: 'tên câu thần chú, tên bùa chú, tên sách phép',
    note: 'luyện phép/nhập định',
    scene: 'cảnh học viện (nến lơ lửng, tiếng chuông tháp, sương trên mái đá)',
    themes: [],
    v: {
      group: 'học viện', title: 'Viện Trưởng', seat: 'ghế Viện Trưởng', seatShort: 'ngai viện trưởng', place: 'đại sảnh học viện', guard: 'trông coi đại sảnh học viện',
      leave: 'lên tháp nhập định để tụ lại ma lực', leaveShort: 'lên tháp nhập định', awayWord: 'nhập định', awayNow: 'đang nhập định trên tháp chưa xuống được',
      backWord: 'xuống tháp', backState: 'ma lực tràn đầy', chores: 'việc học viện', calmDay: 'Giữa một ngày học viện yên ả', practice: 'luyện phép',
      noInventShort: 'thần chú hay sách phép',
    },
  },
  {
    id: 'xomcho',
    label: 'Xóm chợ miền Tây',
    setting: 'hai cô chủ sạp trưởng thành ở khu chợ, tán tỉnh nhau lúc vãn khách',
    banKind: 'công nghệ',
    tongue: 'xóm chợ',
    allow: [],
    translate: [
      'khởi động lại / đang nạp dữ liệu = đang đi chợ sớm, đi đám giỗ/đám cưới bên xóm kế, nằm võng nghỉ trưa, ra vườn hái rau; nạp xong = về tới xóm, xách giỏ về nhà.',
      'Google Sheet / dữ liệu = cuốn sổ nợ, sổ ghi bán hàng, sổ hụi, chuyện trong xóm; mỗi dòng/ô là một trang sổ hay một chuyện xóm (không nêu tên người thật).',
      'nạp chậm = đi chợ chưa về, gánh hàng còn nặng, nằm võng chưa dậy; tiến độ = đã bán được mấy mớ rau, đã ghé mấy nhà.',
      'giữ phòng voice = ngồi giữ đầu xóm/giữ sạp/ngồi hiên nhà trông xóm; ngai vị trùm bot = ngôi Bà Trùm Xóm, ghế Tổ Trưởng khu phố.',
    ],
    flavor: 'Giọng xóm chợ chỉ là gia vị nhẹ (xưng hô thân mật, vài từ như bà trùm, đầu xóm, sạp, võng),',
    noShow: 'chuyện buôn bán',
    noInvent: 'tên người thật trong xóm, tên chợ, giá cả cụ thể',
    note: 'buôn bán/đi chợ',
    scene: 'cảnh xóm chợ (tiếng xuồng máy, mùi cá kho, võng đong đưa)',
    themes: [],
    v: {
      group: 'xóm', title: 'Bà Trùm Xóm', seat: 'ngôi Bà Trùm Xóm', seatShort: 'ghế bà trùm', place: 'đầu xóm', guard: 'ngồi giữ đầu xóm',
      leave: 'đi chợ sớm rồi nằm võng nghỉ một chút cho lại sức', leaveShort: 'đi chợ sớm', awayWord: 'đi chợ', awayNow: 'đang đi chợ chưa về tới xóm',
      backWord: 'về xóm', backState: 'xách giỏ đầy ắp, khỏe re', chores: 'việc xóm', calmDay: 'Giữa buổi trưa xóm yên ả', practice: 'buôn bán',
      noInventShort: 'giá cả hay tên người trong xóm',
    },
  },
  {
    id: 'haitac',
    label: 'Hải tặc / ra khơi',
    setting: 'hai nữ thuyền trưởng trưởng thành đi chung một con tàu, tán tỉnh nhau',
    banKind: 'công nghệ',
    tongue: 'hải tặc',
    allow: [],
    translate: [
      'khởi động lại / đang nạp dữ liệu = đang xuống khoang nghỉ dưỡng sức, đi dò kho báu ở đảo xa, neo thuyền vào cảng tiếp tế, nằm võng dưới hầm tàu; nạp xong = lên boong, buồm căng gió.',
      'Google Sheet / dữ liệu = hải đồ, nhật ký hải trình, la bàn cổ, cuộn bản đồ kho báu; mỗi dòng/ô là một hải trình hay một ký hiệu trên bản đồ.',
      'nạp chậm = thuyền còn neo, gió chưa thổi, vết thương chưa lành; tiến độ = đã đi qua mấy vùng biển, đã dò được mấy hòn đảo.',
      'giữ phòng voice = đứng giữ bánh lái/giữ boong tàu; ngai vị trùm bot = ghế Thuyền Trưởng, bánh lái chỉ huy cả băng.',
    ],
    flavor: 'Giọng hải tặc chỉ là gia vị nhẹ (xưng hô, vài từ như thuyền trưởng, bánh lái, boong tàu, hải trình),',
    noShow: 'chiến tích',
    noInvent: 'tên đảo, tên tàu, tên kho báu, số vàng bạc cụ thể',
    note: 'nghỉ dưỡng/hải trình',
    scene: 'cảnh biển (sóng vỗ mạn tàu, cờ phần phật, hải âu lượn)',
    themes: ['ví đối phương là kho báu hoặc hướng la bàn của mình'],
    v: {
      group: 'băng', title: 'Thuyền Trưởng', seat: 'ghế Thuyền Trưởng', seatShort: 'ghế chỉ huy', place: 'boong tàu', guard: 'đứng giữ bánh lái ở boong tàu',
      leave: 'xuống khoang nghỉ dưỡng sức cho lành lặn lại', leaveShort: 'xuống khoang nghỉ dưỡng', awayWord: 'nghỉ dưỡng', awayNow: 'đang nghỉ dưỡng dưới khoang chưa lên boong được',
      backWord: 'lên boong', backState: 'khỏe mạnh, buồm căng gió', chores: 'việc trên tàu', calmDay: 'Giữa ngày biển lặng', practice: 'dò hải đồ',
      noInventShort: 'đảo hay kho báu cụ thể',
    },
  },
  {
    id: 'chiem',
    label: 'Bạn cùng nhà',
    setting: 'hai cô gái trưởng thành thuê chung nhà (không có quan hệ ruột thịt), tán tỉnh nhau',
    banKind: 'công nghệ',
    tongue: 'đời sống chung nhà',
    allow: [],
    translate: [
      'khởi động lại / đang nạp dữ liệu = đang ngủ trưa, đi tắm, đi siêu thị, nằm ôm gối ngủ nướng; nạp xong = ngủ dậy, tắm xong, đi chợ về.',
      'Google Sheet / dữ liệu = sổ chi tiêu chung, cuốn album ảnh, sổ tay bí mật, tờ giấy nhớ dán tủ lạnh; mỗi dòng/ô là một trang sổ hay một tấm ảnh.',
      'nạp chậm = ngủ nướng chưa dậy, tắm lâu, dọn phòng còn dang dở; tiến độ = đã dọn xong mấy phòng, đã rửa mấy cái chén.',
      'giữ phòng voice = ngồi giữ phòng khách/giữ ghế sofa; ngai vị trùm bot = ngôi Bà Chủ Nhà, chiếc ghế sofa to nhất.',
    ],
    flavor: 'Giọng bạn cùng nhà chỉ là gia vị nhẹ (xưng hô thân mật, vài từ như ghế sofa, phòng khách, nấu cơm, dọn nhà),',
    noShow: 'chuyện đảm đang',
    noInvent: 'tên người khác, chuyện riêng tư, con số cụ thể',
    note: 'ngủ nướng/việc nhà',
    scene: 'cảnh trong nhà (quạt quay, tiếng tivi, mùi cơm mới)',
    themes: [],
    v: {
      group: 'nhà', title: 'Bà Chủ Nhà', seat: 'ngôi Bà Chủ Nhà', seatShort: 'ghế sofa', place: 'phòng khách', guard: 'trông coi phòng khách',
      leave: 'đi ngủ trưa một giấc cho lại sức', leaveShort: 'đi ngủ trưa', awayWord: 'ngủ trưa', awayNow: 'đang ngủ trưa chưa dậy được',
      backWord: 'ngủ dậy', backState: 'tươi tỉnh, má còn hằn vết gối', chores: 'việc nhà', calmDay: 'Giữa buổi chiều cuối tuần yên ả', practice: 'dọn dẹp',
      noInventShort: 'chuyện riêng trong nhà',
    },
  },
];

// Chủ đề hẹn hò: [id, tên, nơi chốn, đồ vật quanh đó, việc làm lúc vắng]
const DATES = [
  ['caphe', 'Quán cà phê ngày mưa', 'một quán cà phê nhỏ ngày mưa', 'ly cà phê, ô cửa kính, tiếng mưa', 'đi trú mưa'],
  ['chodem', 'Đi chợ đêm', 'khu chợ đêm đông vui', 'xiên nướng, đèn lồng, trà sữa', 'đi xếp hàng mua đồ ăn'],
  ['camtrai', 'Cắm trại ngắm sao', 'bãi cắm trại trên đồi', 'lửa trại, lều, bầu trời sao', 'đi nhặt củi'],
  ['bien', 'Đi biển', 'bãi biển chiều hoàng hôn', 'vỏ sò, sóng, nước dừa', 'đi dạo dọc bờ cát'],
  ['bepnha', 'Nấu ăn chung', 'căn bếp nhỏ ở nhà', 'tạp dề, nồi canh, gia vị', 'đi mua thêm rau'],
  ['rapphim', 'Xem phim', 'rạp chiếu phim tối muộn', 'bắp rang, ghế đôi, vé xem phim', 'đi mua bắp nước'],
  ['amnhac', 'Đêm nhạc', 'một đêm nhạc ngoài trời', 'cây đàn, bài hát, ánh đèn', 'đi chỉnh dây đàn'],
  ['dalat', 'Du lịch Đà Lạt', 'phố núi mù sương', 'áo len, sữa đậu nành nóng, đồi thông', 'đi mua thêm áo ấm'],
  ['tiemhoa', 'Tiệm hoa', 'một tiệm hoa đầu ngõ', 'bó hoa, ruy băng, chậu cây', 'đi giao hoa'],
  ['thuvien', 'Thư viện', 'góc thư viện yên tĩnh', 'trang sách, mẩu giấy nhắn, bút chì', 'đi tìm sách'],
  ['hoixuan', 'Hội xuân', 'hội xuân đầu năm', 'bao lì xì, hoa đào, trò ném vòng', 'đi xin chữ'],
  ['trungthu', 'Đêm trung thu', 'đêm rằm trung thu', 'lồng đèn, bánh nướng, trăng tròn', 'đi thắp đèn'],
  ['noel', 'Giáng sinh', 'phố đêm Giáng sinh', 'cây thông, khăn len, ca cao nóng', 'đi gói quà'],
  ['thucung', 'Quán thú cưng', 'quán cà phê mèo', 'mèo con, hạt thưởng, gối ôm', 'đi cho mèo ăn'],
  ['chuyentau', 'Chuyến tàu đêm', 'chuyến tàu đêm đi xa', 'vé tàu, cửa sổ, chăn mỏng', 'đi lấy nước ấm'],
  ['vuonrau', 'Làm vườn', 'khu vườn nhỏ sau nhà', 'bình tưới, dâu chín, nón lá', 'đi tưới cây'],
];
for (const [id, label, place, things, errand] of DATES) {
  TOPICS.push({
    id, label,
    setting: `hai cô gái trưởng thành đang hẹn hò ở ${place} và tán tỉnh nhau`,
    banKind: 'công nghệ', tongue: 'đời thường của buổi hẹn', allow: [],
    translate: [
      `khởi động lại / đang nạp dữ liệu = ${errand}, lát quay lại.`,
      `Google Sheet / dữ liệu = ${things}.`,
      'nạp chậm = còn lề mề, chưa xong việc.',
      'giữ phòng voice = ngồi đợi ở chỗ hẹn.',
    ],
    flavor: `Cảnh ${label.toLowerCase()} chỉ là gia vị nhẹ (${things}),`,
    noShow: 'hiểu biết', noInvent: 'tên người, địa chỉ hay sự kiện', note: errand,
    scene: `${place} (${things})`, themes: [],
    v: {
      group: 'nhóm', title: 'người thương', seat: 'chỗ ngồi cạnh nhau', seatShort: 'chỗ ngồi', place, guard: 'ngồi đợi ở chỗ hẹn',
      leave: errand, leaveShort: errand, awayWord: errand, awayNow: `đang ${errand}, chưa quay lại được`,
      backWord: 'quay lại', backState: 'xong việc rồi', chores: 'việc riêng', calmDay: 'Giữa ngày rảnh rỗi', practice: 'bận việc',
      noInventShort: 'chuyện ngoài buổi hẹn',
    },
  });
}

const BY_ID = new Map(TOPICS.map((t) => [t.id, t]));

const leakCache = new Map();
function leakRegex(topic) {
  if (!leakCache.has(topic.id)) {
    const on = BAN.filter((b) => !(topic.allow || []).includes(b.label));
    const ascii = on.flatMap((b) => b.ascii || []);
    const phrase = on.flatMap((b) => b.phrase || []);
    const parts = [];
    if (ascii.length) parts.push(`\\b(${ascii.join('|')})\\b`);
    parts.push(...phrase);
    leakCache.set(topic.id, new RegExp(parts.join('|'), 'i'));
  }
  return leakCache.get(topic.id);
}

// Câu AI lỡ dùng từ công nghệ không hợp thế giới này -> true (nơi gọi sẽ bỏ, dùng câu có sẵn).
function leaksModern(text, topic) {
  return leakRegex(topic || TOPICS[0]).test(String(text || ''));
}

// Số ngày kể từ 1/1/1970 theo giờ Việt Nam (UTC+7) — đổi chủ đề đúng lúc nửa đêm giờ VN (giống cách đổi vai).
function vnDayNumber(now = Date.now()) {
  return Math.floor((now + 7 * 3600 * 1000) / 86400000);
}

// raw: giá trị ENV (id cách nhau bằng dấu phẩy/cách). Trả danh sách chủ đề được dùng, luôn theo thứ tự trong TOPICS để 2 bot khớp nhau.
function poolFrom(raw) {
  const ids = String(raw == null ? '' : raw).toLowerCase().split(/[\s,;|]+/).filter(Boolean);
  if (!ids.length || ids.includes('all')) return TOPICS;
  const pool = TOPICS.filter((t) => ids.includes(t.id));
  return pool.length ? pool : TOPICS;
}

// Bộ sinh số ngẫu nhiên có hạt giống (mulberry32): cùng hạt giống -> cùng dãy số ở cả 2 bot.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Thứ tự xáo của 1 "vòng" (n ngày liền, mỗi chủ đề đúng 1 lần). Hạt giống = số vòng + số chủ đề.
function shuffledOrder(n, cycle) {
  const ord = Array.from({ length: n }, (_, i) => i);
  const rnd = seeded(Math.imul(cycle + 1, 2654435761) ^ Math.imul(n, 40503));
  for (let i = n - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [ord[i], ord[j]] = [ord[j], ord[i]];
  }
  return ord;
}

// Khoảng cách tối thiểu (ngày) trước khi 1 chủ đề được lặp lại. Cần khoảng 27 chủ đề trở lên để đủ 13.
const MIN_GAP = 13;
const EPOCH_DAY = 0; // mốc đếm vòng, giống nhau ở 2 bot

// Xáo từng vòng; đầu vòng mới không lấy lại các chủ đề vừa dùng ở cuối vòng trước.
function orderOf(n, cycle) {
  const gap = Math.min(MIN_GAP, Math.floor((n - 1) / 2));
  let ord = shuffledOrder(n, 0);
  for (let c = 1; c <= cycle; c += 1) {
    const recent = new Set(ord.slice(n - gap));
    const next = shuffledOrder(n, c);
    const head = next.filter((i) => !recent.has(i)).slice(0, gap);
    ord = head.concat(next.filter((i) => !head.includes(i)));
  }
  return ord;
}

// Chủ đề của ngày hôm nay: ngẫu nhiên nhưng cả 2 bot tính ra cùng kết quả (hạt giống là số ngày giờ VN).
function topicOf(now = Date.now(), raw) {
  const pool = poolFrom(raw);
  const n = pool.length;
  if (n === 1) return pool[0];
  const day = Math.max(0, vnDayNumber(now) - EPOCH_DAY);
  return pool[orderOf(n, Math.floor(day / n))[day % n]];
}

// id (hoặc chính topic) -> topic; không có thì null.
function resolve(x) {
  if (x && typeof x === 'object' && x.id && BY_ID.has(x.id)) return BY_ID.get(x.id);
  return BY_ID.get(String(x || '').trim().toLowerCase()) || null;
}

// Lời dặn "thế giới" đưa cho AI (đặt trong system prompt).
function buildWorld(t) {
  const ban = BAN.filter((b) => !(t.allow || []).includes(b.label)).map((b) => b.label).join(', ');
  return (
    `THẾ GIỚI: ${t.setting}: "Tiểu Mộng" (chị) và "Tiểu Nhất" (em), cả hai đều là phụ nữ trưởng thành. Xưng hô theo vai.\n` +
    `KHÔNG có chuyện tranh ghế, giành ngôi hay thắng thua: chỉ có hai người đang hẹn hò, nhớ nhau và trêu nhau.\n` +
    `TUYỆT ĐỐI KHÔNG dùng từ ${t.banKind}: ${ban}. Hãy dịch sang ngôn ngữ ${t.tongue}:\n` +
    t.translate.slice(0, 3).map((x) => `- ${x}\n`).join('') +
    'Văn phong: hai người đang tán tỉnh nhau thật — tự nhiên, dí dỏm, ngọt vừa phải, không sến, không gợi dục. ' +
    `${t.flavor} KHÔNG biến mỗi câu thành màn khoe ${t.noShow}. ` +
    'Phản ứng TRỰC TIẾP vào điều đối phương vừa nói (đón lấy, thả lại, trêu cho ngượng). ' +
    `TUYỆT ĐỐI không tự bịa ${t.noInvent}; chuyện ${t.note} chỉ nhắc thoáng qua khi nói về việc đang ${t.v.awayWord}.\n` +
    'Cách xưng hô vẫn theo VAI của hôm nay; chỉ từ vựng và bối cảnh là của thế giới này.\n'
  );
}

// Hướng gợi ý để mỗi lượt khịa một kiểu (chung cho mọi chủ đề + riêng từng chủ đề).
function themesOf(t) {
  const v = t.v;
  return [
    'khen thẳng một nét đáng yêu của đối phương rồi giả vờ như không có gì',
    'thả thính bằng chơi chữ hoặc ví von với đồ vật quanh đó',
    'đẩy kéo: làm cao một câu rồi lộ ra là rất thích',
    'quan tâm chăm sóc (ăn uống, nghỉ ngơi, lạnh hay mệt) một cách tình tứ',
    'ghen nhẹ, dỗi yêu, đòi được dỗ',
    'rủ đối phương một buổi hẹn nho nhỏ hợp với thế giới hôm nay',
    'hỏi một câu đố mẹo mà đáp án là chính đối phương',
    'bắt bẻ câu đối phương vừa nói thành lời tỏ tình',
    'nói nhỏ một lời thật lòng rồi ngượng, lảng sang chuyện khác',
    'ra điều kiện đổi chác dễ thương (một nụ cười, một cái nắm tay)',
    'làm nũng hoặc trêu cho đối phương đỏ mặt',
    'giả vờ lạnh lùng nhưng hành động thì chiều hết mực',
    `tả nhanh ${t.scene} rồi lái sang chuyện được ở cạnh nhau`,
    ...(t.themes || []),
  ];
}

function pickThemes(t, n = 2, rng = Math.random) {
  const pool = themesOf(t);
  const out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return out;
}

// Tình huống từng câu. who = 'main' (bot chính, đóng Tiểu Mộng) | 'mini' (bot nhỏ, đóng Tiểu Nhất).
function situations(t, who) {
  const v = t.v;
  if (who === 'mini') {
    return {
      victory: `Tiểu Mộng vừa ${v.leaveShort}, bạn (Tiểu Nhất) ở lại đợi. Nói một câu tình tứ: mới xa đã nhớ, mong chị về sớm.`,
      concede: `Tiểu Mộng đã ${v.backWord}. Bạn (Tiểu Nhất) vui vì được gặp lại, nói một câu chia tay tình tứ, hẹn hôm sau rồi đi nghỉ.`,
      visitBanter: `Tiểu Mộng vừa đánh thức bạn (Tiểu Nhất) giữa ngày để trò chuyện. Đáp TRỰC TIẾP câu chị ấy vừa nói bằng một ý MỚI để tán, chưa chào tạm biệt.`,
      visitEnd: `Cuộc trò chuyện sắp hết, bạn (Tiểu Nhất) đi ngủ lại. Chào tạm biệt Tiểu Mộng bằng một câu tình tứ, hẹn lần sau.`,
      banter: `Tiểu Mộng ${v.awayNow}; bạn (Tiểu Nhất) đang đợi. Đáp TRỰC TIẾP câu chị ấy vừa nói bằng một ý MỚI: đón thính, thả lại, trêu cho chị ấy ngượng.`,
    };
  }
  return {
    defeat: `Bạn (Tiểu Mộng) sắp ${v.leave}. Nói một câu tạm xa tình tứ, dặn Tiểu Nhất đợi mình về.`,
    comeback: `Bạn (Tiểu Mộng) vừa ${v.backWord}, gặp lại Tiểu Nhất đang đợi. Nói một câu đoàn tụ ngọt ngào.`,
    visitOpen: `${v.calmDay}, bạn (Tiểu Mộng) rảnh nên đánh thức Tiểu Nhất vì muốn trò chuyện với em. Mở lời tán tỉnh.`,
    visitBanter: `Bạn (Tiểu Mộng) đang trò chuyện với Tiểu Nhất. Đáp TRỰC TIẾP câu em ấy vừa nói bằng một ý MỚI để tán, chưa chào tạm biệt.`,
    visitEnd: `Bạn (Tiểu Mộng) phải quay về lo ${v.chores}. Chào tạm biệt Tiểu Nhất bằng một câu tình tứ, hẹn lần sau.`,
    banter: `Bạn (Tiểu Mộng) ${v.awayNow}; Tiểu Nhất đang đợi bạn. Đáp TRỰC TIẾP câu em ấy vừa nói bằng một ý MỚI: đón thính, thả lại, trêu cho em ấy ngượng.`,
  };
}

module.exports = { TOPICS, BAN, topicOf, poolFrom, resolve, vnDayNumber, buildWorld, themesOf, pickThemes, situations, leaksModern };
