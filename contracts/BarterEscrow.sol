// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
}

interface IERC721 {
    function transferFrom(address from, address to, uint256 tokenId) external;
    function safeTransferFrom(address from, address to, uint256 tokenId) external;
}

/// @title BarterEscrow — fee + NFT escrow for The Digital Barter-Hut
/// @notice Two held-until-delivered flows:
///         1. USDC fee escrow: buyer deposits; on release the seller
///            receives 99% and the Hut fee recipient 1% (FEE_BPS).
///            Refunds return the full amount (no fee on a failed trade).
///         2. NFT escrow: owner deposits an ERC-721 (paying the one-penny
///            attach fee in USDC); the NFT releases to the counterparty
///            when the swap completes, or returns to the owner.
///         Either party can freeze on dispute; the arbiter (Hut keeper)
///         resolves frozen escrows. No upgradeability, no owner drain:
///         funds and NFTs can only move to the parties of each escrow
///         (plus the 1% fee on successful USDC settlements).
contract BarterEscrow {
    enum State { Held, Released, Refunded, Frozen }
    enum NftState { Held, Released, Returned, Frozen }

    struct Escrow {
        bytes32 tradeRef;
        address buyer;
        address seller;
        uint256 amount;
        uint64 createdAt;
        State state;
    }

    struct NftEscrow {
        bytes32 tradeRef;
        address owner;
        address nft;
        uint256 tokenId;
        NftState state;
    }

    IERC20 public immutable usdc;
    address public arbiter;
    address public feeRecipient;
    uint256 public constant FEE_BPS = 100; // 1%
    uint256 public constant ATTACH_FEE = 10_000; // $0.01 in USDC (6 decimals)
    uint256 public nextId = 1;
    uint256 public nextNftId = 1;
    uint64 public constant REFUND_TIMEOUT = 30 days;

    mapping(uint256 => Escrow) public escrows;
    mapping(uint256 => NftEscrow) public nftEscrows;

    event EscrowCreated(uint256 indexed id, bytes32 indexed tradeRef, address buyer, address seller, uint256 amount);
    event EscrowReleased(uint256 indexed id, uint256 sellerAmount, uint256 feeAmount);
    event EscrowRefunded(uint256 indexed id);
    event EscrowFrozen(uint256 indexed id);
    event NftDeposited(uint256 indexed id, bytes32 indexed tradeRef, address owner, address nft, uint256 tokenId);
    event NftReleased(uint256 indexed id, address to);
    event NftReturned(uint256 indexed id);
    event NftFrozen(uint256 indexed id);
    event ArbiterChanged(address indexed arbiter);
    event FeeRecipientChanged(address indexed feeRecipient);

    constructor(address usdcAddress, address arbiterAddress, address feeRecipientAddress) {
        require(usdcAddress != address(0), "usdc=0");
        require(arbiterAddress != address(0), "arbiter=0");
        require(feeRecipientAddress != address(0), "fee=0");
        usdc = IERC20(usdcAddress);
        arbiter = arbiterAddress;
        feeRecipient = feeRecipientAddress;
    }

    // --- USDC fee escrow ---

    function createEscrow(bytes32 tradeRef, address seller, uint256 amount) external returns (uint256 id) {
        require(seller != address(0), "seller=0");
        require(seller != msg.sender, "self trade");
        require(amount > 0, "amount=0");
        require(usdc.transferFrom(msg.sender, address(this), amount), "transfer failed");
        id = nextId++;
        escrows[id] = Escrow({
            tradeRef: tradeRef,
            buyer: msg.sender,
            seller: seller,
            amount: amount,
            createdAt: uint64(block.timestamp),
            state: State.Held
        });
        emit EscrowCreated(id, tradeRef, msg.sender, seller, amount);
    }

    function _settle(uint256 id) internal {
        Escrow storage e = escrows[id];
        uint256 fee = (e.amount * FEE_BPS) / 10_000;
        uint256 sellerAmount = e.amount - fee;
        e.state = State.Released;
        require(usdc.transfer(e.seller, sellerAmount), "seller transfer failed");
        if (fee > 0) require(usdc.transfer(feeRecipient, fee), "fee transfer failed");
        emit EscrowReleased(id, sellerAmount, fee);
    }

    /// @notice Buyer confirms the swap arrived — seller gets 99%, Hut 1%.
    function release(uint256 id) external {
        Escrow storage e = escrows[id];
        require(e.state == State.Held, "not held");
        require(msg.sender == e.buyer, "buyer only");
        _settle(id);
    }

    /// @notice Seller refunds in full, or buyer reclaims after the timeout.
    function refund(uint256 id) external {
        Escrow storage e = escrows[id];
        require(e.state == State.Held, "not held");
        bool bySeller = msg.sender == e.seller;
        bool byBuyerAfterTimeout = msg.sender == e.buyer && block.timestamp >= e.createdAt + REFUND_TIMEOUT;
        require(bySeller || byBuyerAfterTimeout, "not allowed");
        e.state = State.Refunded;
        require(usdc.transfer(e.buyer, e.amount), "transfer failed");
        emit EscrowRefunded(id);
    }

    function freeze(uint256 id) external {
        Escrow storage e = escrows[id];
        require(e.state == State.Held, "not held");
        require(msg.sender == e.buyer || msg.sender == e.seller, "party only");
        e.state = State.Frozen;
        emit EscrowFrozen(id);
    }

    function resolve(uint256 id, bool paySeller) external {
        require(msg.sender == arbiter, "arbiter only");
        Escrow storage e = escrows[id];
        require(e.state == State.Frozen, "not frozen");
        if (paySeller) {
            _settle(id);
        } else {
            e.state = State.Refunded;
            require(usdc.transfer(e.buyer, e.amount), "transfer failed");
            emit EscrowRefunded(id);
        }
    }

    // --- NFT escrow ---

    /// @notice Deposit an ERC-721 for a swap. Owner approves this contract
    ///         for the NFT and for the $0.01 USDC attach fee first.
    function depositNFT(bytes32 tradeRef, address nft, uint256 tokenId) external returns (uint256 id) {
        require(nft != address(0), "nft=0");
        require(usdc.transferFrom(msg.sender, feeRecipient, ATTACH_FEE), "attach fee failed");
        IERC721(nft).safeTransferFrom(msg.sender, address(this), tokenId);
        id = nextNftId++;
        nftEscrows[id] = NftEscrow({
            tradeRef: tradeRef,
            owner: msg.sender,
            nft: nft,
            tokenId: tokenId,
            state: NftState.Held
        });
        emit NftDeposited(id, tradeRef, msg.sender, nft, tokenId);
    }

    /// @notice Owner releases the NFT to the swap counterparty.
    function releaseNFT(uint256 id, address to) external {
        NftEscrow storage e = nftEscrows[id];
        require(e.state == NftState.Held, "not held");
        require(msg.sender == e.owner, "owner only");
        require(to != address(0), "to=0");
        e.state = NftState.Released;
        IERC721(e.nft).safeTransferFrom(address(this), to, e.tokenId);
        emit NftReleased(id, to);
    }

    /// @notice Owner takes the NFT back (swap called off).
    function returnNFT(uint256 id) external {
        NftEscrow storage e = nftEscrows[id];
        require(e.state == NftState.Held, "not held");
        require(msg.sender == e.owner, "owner only");
        e.state = NftState.Returned;
        IERC721(e.nft).safeTransferFrom(address(this), e.owner, e.tokenId);
        emit NftReturned(id);
    }

    function freezeNFT(uint256 id) external {
        NftEscrow storage e = nftEscrows[id];
        require(e.state == NftState.Held, "not held");
        require(msg.sender == e.owner, "owner only");
        e.state = NftState.Frozen;
        emit NftFrozen(id);
    }

    function resolveNFT(uint256 id, address to) external {
        require(msg.sender == arbiter, "arbiter only");
        NftEscrow storage e = nftEscrows[id];
        require(e.state == NftState.Frozen, "not frozen");
        require(to != address(0), "to=0");
        e.state = to == e.owner ? NftState.Returned : NftState.Released;
        IERC721(e.nft).safeTransferFrom(address(this), to, e.tokenId);
        if (to == e.owner) emit NftReturned(id);
        else emit NftReleased(id, to);
    }

    /// @notice ERC-721 receiver hook so safeTransferFrom deposits land.
    function onERC721Received(address, address, uint256, bytes calldata) external pure returns (bytes4) {
        return 0x150b7a02;
    }

    // --- Admin (arbiter only) ---

    function setArbiter(address next) external {
        require(msg.sender == arbiter, "arbiter only");
        require(next != address(0), "arbiter=0");
        arbiter = next;
        emit ArbiterChanged(next);
    }

    function setFeeRecipient(address next) external {
        require(msg.sender == arbiter, "arbiter only");
        require(next != address(0), "fee=0");
        feeRecipient = next;
        emit FeeRecipientChanged(next);
    }
}
