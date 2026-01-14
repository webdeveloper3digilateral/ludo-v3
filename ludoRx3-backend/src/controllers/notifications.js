import db from "../config/db.js";
 
// Get notifications for a player on a specific board
 
export const getNotifications = async (req, res) => {
  try {
    const { boardId } = req.query;
 
    if (!boardId) {
      return res.status(400).json({
        ok: false,
        msg: "Missing boardId",
      });
    }
 
    // ✅ Group by message and timestamp to avoid duplicates
    const [notifications] = await db.execute(
      `SELECT
        MIN(id) as id,
        boardId,
        MIN(playerId) as playerId,
        teamName,
        type,
        message,
        MIN(metadata) as metadata,
        MIN(isRead) as isRead,
        DATE_FORMAT(createdAt, '%Y-%m-%d %H:%i:%s') as createdAt
       FROM notifications
       WHERE boardId = ?
       GROUP BY boardId, teamName, type, message, DATE_FORMAT(createdAt, '%Y-%m-%d %H:%i:%s')
       ORDER BY createdAt DESC
       LIMIT 100`,
      [boardId]
    );
 
    return res.json({
      ok: true,
      data: notifications.map((n) => ({
        id: n.id,
        boardId: n.boardId,
        playerId: n.playerId,
        teamName: n.teamName,
        type: n.type,
        message: n.message,
        metadata: typeof n.metadata === 'string' ? JSON.parse(n.metadata) : (n.metadata || {}),
        isRead: n.isRead === 1,
        createdAt: n.createdAt,
      })),
    });
  } catch (err) {
    console.error("Error fetching notifications:", err);
    return res.status(500).json({
      ok: false,
      msg: "Failed to fetch notifications",
      error: err.message,
    });
  }
};
 
 
 
// Mark notification as read
export const markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
 
    await db.execute(
      `UPDATE notifications SET isRead = 1 WHERE id = ?`,
      [id]
    );
 
    return res.json({
      ok: true,
      msg: "Notification marked as read",
    });
  } catch (err) {
    console.error("Error marking notification as read:", err);
    return res.status(500).json({
      ok: false,
      msg: "Failed to mark notification as read",
      error: err.message,
    });
  }
};
 
// Mark all notifications as read for a player on a board
export const markAllAsRead = async (req, res) => {
  try {
    const { boardId, playerId } = req.body;
 
    if (!boardId || !playerId) {
      return res.status(400).json({
        ok: false,
        msg: "Missing boardId or playerId",
      });
    }
 
    await db.execute(
      `UPDATE notifications
       SET isRead = 1
       WHERE boardId = ? AND playerId = ? AND isRead = 0`,
      [boardId, playerId]
    );
 
    return res.json({
      ok: true,
      msg: "All notifications marked as read",
    });
  } catch (err) {
    console.error("Error marking all notifications as read:", err);
    return res.status(500).json({
      ok: false,
      msg: "Failed to mark all notifications as read",
      error: err.message,
    });
  }
};
 
 