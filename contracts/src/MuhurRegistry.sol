// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Mühür — kiralama teslim/iade kanıt defteri
/// @notice Kayıt sırasında her saniyelik video parçasının özeti zincire yazılır.
///         Kurallar:
///         1. Teslim kaydı kapanınca, kaydı yapan dışındaki biri aynı kök özeti imzalayarak
///            "bu durumu gördüm" der (acknowledge). Onay bir kez verilir.
///         2. İade kaydı yalnızca kapanmış, aynı varlığa (plaka/seri no) ait bir teslim kaydına
///            bağlanabilir ve her teslimin tek bir iadesi olur.
/// @dev Paralel yürütme için global sayaç ya da ortak slot yok: her yazma kendi oturumunun
///      slotlarına gider, farklı oturumların işlemleri birbirine çakışmaz. seal() depolamaya
///      yazmaz, yalnızca olay yayar.
contract MuhurRegistry {
    uint8 public constant TESLIM = 0;
    uint8 public constant IADE = 1;

    struct Session {
        address owner; // kaydı yapan tarayıcı cüzdanı
        uint8 kind; // 0 teslim, 1 iade
        bool closed;
        uint32 count; // mühürlü saniye sayısı (kapanışta)
        uint48 openBlock;
        address ackBy; // karşı taraf onayı (yoksa sıfır)
        uint48 closeBlock;
        bytes32 assetRef; // keccak256("muhur:asset:" + normalize(plaka/seri no))
        bytes32 pair; // iade için teslim oturumu; teslim için (varsa) iade oturumu
        bytes32 root; // kök özet (kapanışta)
    }

    mapping(bytes32 => Session) public sessions;

    event Opened(
        bytes32 indexed sid,
        address indexed owner,
        bytes32 indexed assetRef,
        uint8 kind,
        bytes32 pair,
        string mimeType
    );
    event Sealed(bytes32 indexed sid, uint32 indexed index, bytes32 chunkHash, uint32 size, uint64 challengeBlock);
    event Closed(bytes32 indexed sid, uint32 count, bytes32 rootHash);
    event Acknowledged(bytes32 indexed sid, address indexed by, bytes32 rootHash);

    error SessionExists();
    error BadKind();
    error NotHandover();
    error HandoverOpen();
    error AssetMismatch();
    error AlreadyReturned();
    error NotOwner();
    error SessionClosed();
    error NotClosed();
    error SelfAck();
    error AlreadyAcked();
    error RootMismatch();

    /// @param kind 0 teslim, 1 iade
    /// @param pairSid iade için bağlanan teslim oturumu; teslim için sıfır
    function open(bytes32 sid, uint8 kind, bytes32 assetRef, bytes32 pairSid, string calldata mimeType) external {
        if (sessions[sid].owner != address(0)) revert SessionExists();
        if (kind == IADE) {
            Session storage h = sessions[pairSid];
            if (h.owner == address(0) || h.kind != TESLIM) revert NotHandover();
            if (!h.closed) revert HandoverOpen();
            if (h.assetRef != assetRef) revert AssetMismatch();
            if (h.pair != bytes32(0)) revert AlreadyReturned();
            h.pair = sid;
        } else if (kind != TESLIM || pairSid != bytes32(0)) {
            revert BadKind();
        }
        Session storage s = sessions[sid];
        s.owner = msg.sender;
        s.kind = kind;
        s.openBlock = uint48(block.number);
        s.assetRef = assetRef;
        s.pair = pairSid;
        emit Opened(sid, msg.sender, assetRef, kind, pairSid, mimeType);
    }

    /// @notice Bir saniyelik parçayı mühürler. Sıra şartı yok: geciken mühür sonradan gelebilir,
    ///         doğrulayıcı index'e göre sıralar.
    function seal(bytes32 sid, uint32 index, bytes32 chunkHash, uint32 size, uint64 challengeBlock) external {
        Session storage s = sessions[sid];
        if (s.owner != msg.sender) revert NotOwner();
        if (s.closed) revert SessionClosed();
        emit Sealed(sid, index, chunkHash, size, challengeBlock);
    }

    function close(bytes32 sid, uint32 count, bytes32 rootHash) external {
        Session storage s = sessions[sid];
        if (s.owner != msg.sender) revert NotOwner();
        if (s.closed) revert SessionClosed();
        s.closed = true;
        s.count = count;
        s.closeBlock = uint48(block.number);
        s.root = rootHash;
        emit Closed(sid, count, rootHash);
    }

    /// @notice Karşı taraf, kapanmış kaydın kök özetini gördüğünü imzalar.
    function acknowledge(bytes32 sid, bytes32 rootHash) external {
        Session storage s = sessions[sid];
        if (!s.closed) revert NotClosed();
        if (msg.sender == s.owner) revert SelfAck();
        if (s.ackBy != address(0)) revert AlreadyAcked();
        if (s.root != rootHash) revert RootMismatch();
        s.ackBy = msg.sender;
        emit Acknowledged(sid, msg.sender, rootHash);
    }
}
