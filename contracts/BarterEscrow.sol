// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
}

/// @title BarterEscrow — fee escrow for The Digital Barter-Hut
/// @notice Holds a buyer's USDC until the swap is confirmed.
///         Buyer releases on delivery; seller can refund; either party
///         can freeze on dispute; the arbiter (Hut keeper) resolves
///         frozen escrows. After the timeout, an unreleased escrow can
///         be refunded by the buyer. No fees, no custody beyond the
///         escrow itself, no upgradeability.
contract BarterEscrow {
    enum State { Held, Released, Refunded, Frozen }

    struct Escrow {
        bytes32 tradeRef;
        address buyer;
        address seller;
        uint256 amount;
        uint64 createdAt;
        State state;
    }

    IERC20 public immutable usdc;
    address public arbiter;
    uint256 public nextId = 1;
    uint64 public constant REFUND_TIMEOUT = 30 days;

    mapping(uint256 => Escrow) public escrows;

    event EscrowCreated(uint256 indexed id, bytes32 indexed tradeRef, address buyer, address seller, uint256 amount);
    event EscrowReleased(uint256 indexed id);
    event EscrowRefunded(uint256 indexed id);
    event EscrowFrozen(uint256 indexed id);
    event ArbiterChanged(address indexed arbiter);

    constructor(address usdcAddress, address arbiterAddress) {
        require(usdcAddress != address(0), "usdc=0");
        require(arbiterAddress != address(0), "arbiter=0");
        usdc = IERC20(usdcAddress);
        arbiter = arbiterAddress;
    }

    /// @notice Deposit USDC for a trade. Buyer must approve this contract first.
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

    /// @notice Buyer confirms the swap arrived — pay the seller.
    function release(uint256 id) external {
        Escrow storage e = escrows[id];
        require(e.state == State.Held, "not held");
        require(msg.sender == e.buyer, "buyer only");
        e.state = State.Released;
        require(usdc.transfer(e.seller, e.amount), "transfer failed");
        emit EscrowReleased(id);
    }

    /// @notice Seller refunds, or buyer reclaims after the timeout.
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

    /// @notice Either party freezes the escrow on dispute.
    function freeze(uint256 id) external {
        Escrow storage e = escrows[id];
        require(e.state == State.Held, "not held");
        require(msg.sender == e.buyer || msg.sender == e.seller, "party only");
        e.state = State.Frozen;
        emit EscrowFrozen(id);
    }

    /// @notice Arbiter resolves a frozen escrow.
    function resolve(uint256 id, bool paySeller) external {
        require(msg.sender == arbiter, "arbiter only");
        Escrow storage e = escrows[id];
        require(e.state == State.Frozen, "not frozen");
        if (paySeller) {
            e.state = State.Released;
            require(usdc.transfer(e.seller, e.amount), "transfer failed");
            emit EscrowReleased(id);
        } else {
            e.state = State.Refunded;
            require(usdc.transfer(e.buyer, e.amount), "transfer failed");
            emit EscrowRefunded(id);
        }
    }

    function setArbiter(address next) external {
        require(msg.sender == arbiter, "arbiter only");
        require(next != address(0), "arbiter=0");
        arbiter = next;
        emit ArbiterChanged(next);
    }
}
