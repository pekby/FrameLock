// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title MuhurRegistry
/// @notice Videonun her saniyesinin SHA-256 özetini, çekim sürerken zincire mühürler.
/// @dev Mühürler yalnızca olay (event) yayar; ortak bir sayaca yazmaz. Böylece farklı
///      kullanıcıların işlemleri Monad'ın paralel yürütmesinde birbirine çakışmaz.
///      Oturum başına tek depolama slotu vardır (sahip + kapalı bayrağı).
contract MuhurRegistry {
    struct Session {
        address owner;
        bool closed;
    }

    /// @notice Oturum kimliği => oturum.
    mapping(bytes32 => Session) public sessions;

    /// @notice Bir kayıt oturumu açıldı.
    /// @param mimeType Kaydın biçimi (ör. "video/webm"); doğrulama sayfası için.
    event Opened(bytes32 indexed sid, address indexed owner, string mimeType);

    /// @notice Bir saniyelik parça mühürlendi.
    /// @param index Parçanın sırası (0'dan başlar, yaklaşık saniye numarası).
    /// @param chunkHash Parçanın ham baytlarının SHA-256 özeti.
    /// @param size Parçanın bayt uzunluğu (doğrulamada dosyayı bölmek için).
    /// @param challengeBlock Bu parça kaydedilirken ekranda gösterilen canlılık kodunun
    ///        türetildiği blok numarası (0 = kod yok).
    event Sealed(
        bytes32 indexed sid,
        uint32 indexed index,
        bytes32 chunkHash,
        uint32 size,
        uint64 challengeBlock
    );

    /// @notice Oturum kapatıldı.
    /// @param count Mühürlenen parça sayısı.
    /// @param rootHash Tüm parçaların zincirlenmiş özeti: h_i = sha256(h_{i-1} || chunkHash_i).
    event Closed(bytes32 indexed sid, uint32 count, bytes32 rootHash);

    error SessionExists();
    error NotOwner();
    error SessionClosed();

    function open(bytes32 sid, string calldata mimeType) external {
        if (sessions[sid].owner != address(0)) revert SessionExists();
        sessions[sid] = Session({owner: msg.sender, closed: false});
        emit Opened(sid, msg.sender, mimeType);
    }

    function seal(
        bytes32 sid,
        uint32 index,
        bytes32 chunkHash,
        uint32 size,
        uint64 challengeBlock
    ) external {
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
        emit Closed(sid, count, rootHash);
    }
}
